import os
import sys
import tempfile
import warnings
from pathlib import Path

import pytest


_ENV_KEYS = (
    "DATABASE_URL",
    "DEVPILOT_TESTING",
    "DEVPILOT_TEST_DATABASE_PATH",
    "DEVPILOT_TEST_DATABASE_ROOT",
)
_PREVIOUS_ENV = {key: os.environ.get(key) for key in _ENV_KEYS}
if "app.db" in sys.modules or "app.main" in sys.modules:
    raise RuntimeError("Application database modules loaded before pytest isolation setup.")

_TEST_DATABASE_ROOT = Path(tempfile.mkdtemp(prefix="devpilot-pytest-")).resolve()
_TEST_DATABASE_PATH = _TEST_DATABASE_ROOT / "devpilot-test.sqlite3"
os.environ["DEVPILOT_TESTING"] = "1"
os.environ["DEVPILOT_TEST_DATABASE_ROOT"] = str(_TEST_DATABASE_ROOT)
os.environ["DEVPILOT_TEST_DATABASE_PATH"] = str(_TEST_DATABASE_PATH)
os.environ["DATABASE_URL"] = f"sqlite+pysqlite:///{_TEST_DATABASE_PATH.as_posix()}"


def _assert_isolated_engine(engine) -> Path:
    root = Path(os.environ["DEVPILOT_TEST_DATABASE_ROOT"]).resolve()
    expected = Path(os.environ["DEVPILOT_TEST_DATABASE_PATH"]).resolve()
    temporary_root = Path(tempfile.gettempdir()).resolve()
    try:
        root.relative_to(temporary_root)
    except ValueError as exc:
        raise RuntimeError("Pytest database directory is outside the system temp directory.") from exc

    if (
        os.environ.get("DEVPILOT_TESTING") != "1"
        or engine.dialect.name != "sqlite"
        or not engine.url.database
        or Path(engine.url.database).resolve() != expected
        or expected.parent != root
        or not root.name.startswith("devpilot-pytest-")
    ):
        raise RuntimeError(
            "Refusing database access: pytest must use its unique temporary SQLite database."
        )
    return expected


@pytest.fixture
def test_database_guard():
    from app.db import engine

    def guard(candidate=engine) -> Path:
        return _assert_isolated_engine(candidate)

    return guard


@pytest.fixture
def test_database_engine():
    from app.db import engine

    return engine


@pytest.fixture(autouse=True)
def _fail_closed_on_non_test_database(test_database_guard) -> None:
    test_database_guard()


@pytest.fixture(scope="session", autouse=True)
def _override_fastapi_database_dependency():
    from app.db import SessionLocal, engine, get_db
    from app.main import app

    _assert_isolated_engine(engine)
    missing = object()
    previous = app.dependency_overrides.get(get_db, missing)

    def override_get_db():
        _assert_isolated_engine(engine)
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    yield
    if previous is missing:
        app.dependency_overrides.pop(get_db, None)
    else:
        app.dependency_overrides[get_db] = previous


def pytest_unconfigure(config) -> None:
    db_module = sys.modules.get("app.db")
    if db_module is not None:
        try:
            _assert_isolated_engine(db_module.engine)
        except RuntimeError as exc:
            warnings.warn(f"Refusing to remove pytest database directory: {exc}")
            return
        db_module.engine.dispose()

    for suffix in ("", "-journal", "-wal", "-shm"):
        candidate = Path(f"{_TEST_DATABASE_PATH}{suffix}")
        if candidate.exists():
            candidate.unlink()
    _TEST_DATABASE_ROOT.rmdir()

    for key, value in _PREVIOUS_ENV.items():
        if value is None:
            os.environ.pop(key, None)
        else:
            os.environ[key] = value
