import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import app
from app.schemas import AnalysisCreate, ChangeReview, RepositoryCreate, ReviewDecision


def test_health_returns_service_status() -> None:
    response = TestClient(app).get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "DevPilot AI API"}


def test_change_review_accepts_only_review_decisions() -> None:
    assert ChangeReview(decision="accepted").decision is ReviewDecision.ACCEPTED

    with pytest.raises(ValidationError):
        ChangeReview(decision="applied")


def test_repository_contract_rejects_non_github_or_nested_urls() -> None:
    repository = RepositoryCreate(github_url="https://github.com/owner/project.git")
    assert str(repository.github_url) == "https://github.com/owner/project.git"

    for url in (
        "https://github.com.evil.test/owner/project",
        "https://github.com/owner/project/tree/main",
        "https://user@github.com/owner/project",
    ):
        with pytest.raises(ValidationError):
            RepositoryCreate(github_url=url)


def test_analysis_contract_requires_a_hex_commit_sha() -> None:
    assert AnalysisCreate(commit_sha="a1b2c3d").commit_sha == "a1b2c3d"

    with pytest.raises(ValidationError):
        AnalysisCreate(commit_sha="not-a-commit")
