from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

import app.db as db_module
from app.core.security import LocalRequestGuard, _SlidingWindowLimiter
from app.main import app
from app.models import AIConfiguration, Base
from app.schemas import RepositoryCreate
from app.services.workspace import WorkspaceError, clone_repository, safe_file_path


def test_repository_url_validation_rejects_encoded_or_invalid_slugs() -> None:
    for url in (
        "https://github.com/owner/repo%2Fother",
        "https://github.com/owner/repo?redirect=example.test",
        "https://github.com/owner/repo/../../outside",
    ):
        with pytest.raises(ValueError):
            RepositoryCreate(github_url=url)


def test_path_validation_rejects_windows_traversal_and_drive_paths(tmp_path: Path) -> None:
    with pytest.raises(WorkspaceError):
        safe_file_path(tmp_path, r"..\..\outside.py")
    with pytest.raises(WorkspaceError):
        safe_file_path(tmp_path, r"C:\outside.py")


@pytest.mark.parametrize(
    "url",
    [
        "https://github.com.evil.example/owner/repo",
        "https://github.com@evil.example/owner/repo",
        "https://github.com/owner/repo?redirect=example.test",
        "https://github.com:invalid/owner/repo",
        "https://github.com/owner/repo/../../outside",
    ],
)
def test_clone_rejects_noncanonical_github_urls(url: str, tmp_path: Path) -> None:
    with pytest.raises(WorkspaceError, match="Only HTTPS GitHub"):
        clone_repository(url, "a" * 40, tmp_path / "workspace")


def test_local_request_guard_rejects_oversized_request_body() -> None:
    response = TestClient(app).post(
        "/api/v1/ai/config",
        content=b"x" * (LocalRequestGuard.max_body_bytes + 1),
        headers={"content-type": "application/json"},
    )

    assert response.status_code == 413
    assert response.json()["detail"] == "Request body exceeds the 1 MiB limit"


def test_local_request_guard_adds_security_headers() -> None:
    response = TestClient(app).get("/api/v1/health")

    assert response.status_code == 200
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["referrer-policy"] == "no-referrer"


def test_sliding_window_limiter_applies_and_expires_rate_limits() -> None:
    limiter = _SlidingWindowLimiter()

    assert limiter.allow("127.0.0.1", "write", 2, now=10)
    assert limiter.allow("127.0.0.1", "write", 2, now=11)
    assert not limiter.allow("127.0.0.1", "write", 2, now=12)
    assert limiter.allow("127.0.0.1", "write", 2, now=71)


def test_postgresql_urls_use_the_psycopg_driver(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(db_module.get_settings(), "database_url", "postgresql://devpilot:local@db/devpilot")

    assert db_module._database_url() == "postgresql+psycopg://devpilot:local@db/devpilot"


def test_sqlite_data_survives_engine_disposal(tmp_path: Path) -> None:
    database_path = tmp_path / "restart-check.db"
    url = f"sqlite+pysqlite:///{database_path.as_posix()}"
    first_engine = create_engine(url)
    Base.metadata.create_all(bind=first_engine)
    with Session(first_engine) as session:
        session.add(AIConfiguration(id=1, provider="openai", model="persistence-check"))
        session.commit()
    first_engine.dispose()

    second_engine = create_engine(url)
    with Session(second_engine) as session:
        saved = session.get(AIConfiguration, 1)
        assert saved is not None
        assert saved.model == "persistence-check"
    second_engine.dispose()
