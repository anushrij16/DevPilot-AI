from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient

from app import models
from app.db import SessionLocal, init_db
from app.main import app
import app.api.v1 as v1


@pytest.fixture(autouse=True)
def clean_database(test_database_guard) -> None:
    test_database_guard()
    init_db()
    db = SessionLocal()
    try:
        db.query(models.PullRequestDraft).delete()
        db.query(models.AgentRun).delete()
        db.query(models.CodeChange).delete()
        db.query(models.TestArtifact).delete()
        db.query(models.Finding).delete()
        db.query(models.Analysis).delete()
        db.query(models.Repository).delete()
        db.query(models.AIConfiguration).delete()
        db.commit()
    finally:
        db.close()


def test_repository_registration_listing_and_dashboard(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        v1,
        "get_repository",
        lambda owner, name: {
            "full_name": f"{owner}/{name}",
            "default_branch": "main",
        },
    )
    client = TestClient(app)

    created = client.post(
        "/api/v1/repositories",
        json={"github_url": "https://github.com/acme/storefront.git"},
    )
    assert created.status_code == 201
    body = created.json()
    UUID(body["id"])
    assert body["full_name"] == "acme/storefront"
    assert body["default_branch"] == "main"

    duplicate = client.post(
        "/api/v1/repositories",
        json={"github_url": "https://github.com/acme/storefront"},
    )
    assert duplicate.status_code == 409

    listed = client.get("/api/v1/repositories?limit=25")
    assert listed.status_code == 200
    assert listed.json()["items"][0]["full_name"] == "acme/storefront"

    stats = client.get("/api/v1/dashboard/stats")
    assert stats.status_code == 200
    assert stats.json()["repositories"] == 1
    assert stats.json()["findings"] == 0


def test_dashboard_overview_includes_actual_latest_analysis(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        v1,
        "get_repository",
        lambda owner, name: {
            "full_name": f"{owner}/{name}",
            "default_branch": "main",
        },
    )
    client = TestClient(app)
    repository = client.post(
        "/api/v1/repositories",
        json={"github_url": "https://github.com/acme/overview"},
    ).json()
    analysis_id = uuid4()
    db = SessionLocal()
    try:
        db.add(
            models.Analysis(
                id=analysis_id,
                repository_id=UUID(repository["id"]),
                status=models.AnalysisStatus.COMPLETED,
                summary="1 findings: 1 bugs, 0 security findings",
            )
        )
        db.commit()
    finally:
        db.close()

    overview = client.get("/api/v1/dashboard/overview")

    assert overview.status_code == 200
    body = overview.json()
    assert body["stats"]["completed_analyses"] == 1
    assert body["repositories"][0]["latest_analysis"]["id"] == str(analysis_id)
    assert body["repositories"][0]["latest_analysis"]["status"] == "completed"
    assert body["recent_agent_runs"] == []


def test_analysis_findings_and_change_review(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        v1,
        "get_repository",
        lambda owner, name: {
            "full_name": f"{owner}/{name}",
            "default_branch": "main",
        },
    )
    monkeypatch.setattr(v1, "resolve_commit", lambda owner, name, ref: "a" * 40)
    monkeypatch.setattr(v1, "run_bandit", lambda workspace: [])

    def fake_clone(github_url: str, commit_sha: str, workspace) -> None:
        workspace.mkdir(parents=True, exist_ok=True)
        (workspace / "unsafe.py").write_text(
            "try:\n    exec(input())\nexcept:\n    pass\n",
            encoding="utf-8",
        )

    monkeypatch.setattr(v1, "clone_repository", fake_clone)
    client = TestClient(app)

    repository = client.post(
        "/api/v1/repositories",
        json={"github_url": "https://github.com/acme/storefront"},
    ).json()
    analysis = client.post(
        f"/api/v1/repositories/{repository['id']}/analyses",
        json={"commit_sha": "a1b2c3d"},
    )
    assert analysis.status_code == 202
    analysis_body = analysis.json()
    assert analysis_body["status"] in {"queued", "running", "completed"}

    updated = client.get(f"/api/v1/analyses/{analysis_body['id']}")
    assert updated.status_code == 200
    assert updated.json()["status"] == "completed"
    assert updated.json()["commit_sha"] == "a" * 40

    findings = client.get(f"/api/v1/analyses/{analysis_body['id']}/findings")
    assert findings.status_code == 200
    assert findings.json()["items"]

    finding_id = findings.json()["items"][0]["id"]
    change = client.post(f"/api/v1/findings/{finding_id}/changes")
    assert change.status_code == 409
    assert "Code Fixing Agent" in change.json()["detail"]
    db = SessionLocal()
    try:
        proposed = models.CodeChange(
            id=uuid4(),
            finding_id=UUID(finding_id),
            patch="--- a/unsafe.py\n+++ b/unsafe.py\n",
            status=models.ChangeStatus.PROPOSED,
        )
        db.add(proposed)
        db.commit()
        db.refresh(proposed)
        change_id = str(proposed.id)
    finally:
        db.close()

    review = client.post(
        f"/api/v1/changes/{change_id}/review",
        json={"decision": "accepted"},
    )
    assert review.status_code == 200
    assert review.json()["status"] == "accepted"


def test_duplicate_queued_repository_analysis_is_rejected(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        v1,
        "get_repository",
        lambda owner, name: {
            "full_name": f"{owner}/{name}",
            "default_branch": "main",
        },
    )
    monkeypatch.setattr(v1, "run_repository_analysis", lambda *args: None)
    client = TestClient(app)
    repository = client.post(
        "/api/v1/repositories",
        json={"github_url": "https://github.com/acme/queued"},
    ).json()

    first = client.post(f"/api/v1/repositories/{repository['id']}/analyses", json={})
    duplicate = client.post(f"/api/v1/repositories/{repository['id']}/analyses", json={})

    assert first.status_code == 202
    assert first.json()["status"] == "queued"
    assert duplicate.status_code == 409
