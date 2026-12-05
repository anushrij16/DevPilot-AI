from pathlib import Path
import time

import pytest
from fastapi.testclient import TestClient

from app import models
from app.core.config import get_settings
from app.db import SessionLocal, init_db
from app.integrations.ai import AIProviderError, OpenAIProvider, ProviderResponse, generate_with_retries
from app.main import app
from app.schemas import AIOutput, AIProviderName, AgentType, GeneratedTest
import app.api.ai as ai_api
import app.api.v1 as v1
import app.services.agents as agents


@pytest.mark.parametrize(
    "failure",
    [
        TimeoutError("simulated provider timeout"),
        RuntimeError("simulated rate limit"),
        RuntimeError("simulated invalid credential: fake-secret"),
    ],
)
def test_openai_adapter_sanitizes_mocked_provider_failures(
    monkeypatch: pytest.MonkeyPatch,
    failure: Exception,
) -> None:
    import openai

    class MockClient:
        def __init__(self, *, api_key: str, timeout: int, max_retries: int) -> None:
            assert api_key == "synthetic-test-key"
            assert timeout == 60
            assert max_retries == 0
            self.chat = type(
                "Chat",
                (),
                {
                    "completions": type(
                        "Completions",
                        (),
                        {"create": staticmethod(lambda **kwargs: (_ for _ in ()).throw(failure))},
                    )(),
                },
            )()

    monkeypatch.setattr(get_settings(), "openai_api_key", "synthetic-test-key")
    monkeypatch.setattr(openai, "OpenAI", MockClient)

    with pytest.raises(AIProviderError, match="OpenAI request failed; verify backend configuration and retry") as error:
        OpenAIProvider().generate("system", "prompt", "test-model")

    assert "fake-secret" not in str(error.value)
    assert "simulated" not in str(error.value)


@pytest.fixture(autouse=True)
def clean_ai_database() -> None:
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


class MockProvider:
    def __init__(self) -> None:
        self.output = AIOutput(summary="Mocked structured response")
        self.seen_prompt = ""

    def generate(self, system_prompt: str, user_prompt: str, model: str) -> ProviderResponse:
        assert "untrusted data" in system_prompt
        self.seen_prompt = user_prompt
        return ProviderResponse(
            text=self.output.model_dump_json(),
            prompt_tokens=41,
            completion_tokens=17,
        )


def test_provider_retries_invalid_json_and_returns_a_validated_schema(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class FlakyProvider:
        calls = 0

        def generate(self, system_prompt: str, user_prompt: str, model: str) -> ProviderResponse:
            self.calls += 1
            response_text = "not json" if self.calls == 1 else AIOutput(summary="valid").model_dump_json()
            return ProviderResponse(text=response_text, prompt_tokens=4, completion_tokens=2)

    provider = FlakyProvider()
    monkeypatch.setattr(get_settings(), "ai_max_retries", 1)
    monkeypatch.setattr(time, "sleep", lambda seconds: None)

    output, prompt_tokens, completion_tokens = generate_with_retries(
        provider,
        "system",
        "request",
        "mock-model",
    )

    assert provider.calls == 2
    assert output.summary == "valid"
    assert (prompt_tokens, completion_tokens) == (4, 2)


def test_ai_provider_configuration_persists_model_without_credentials(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = get_settings()
    monkeypatch.setattr(settings, "openai_api_key", None)
    monkeypatch.setattr(settings, "gemini_api_key", None)
    client = TestClient(app)

    updated = client.put(
        "/api/v1/ai/config",
        json={"provider": "gemini", "model": "gemini-2.5-flash"},
    )
    saved = client.get("/api/v1/ai/config")

    assert updated.status_code == 200
    assert updated.json()["provider"] == "gemini"
    assert updated.json()["model"] == "gemini-2.5-flash"
    assert updated.json()["providers"] == {"openai": False, "gemini": False}
    assert saved.json()["provider"] == "gemini"
    assert "api_key" not in saved.json()


def prepare_controlled_repository(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> tuple[TestClient, str, str]:
    settings = get_settings()
    monkeypatch.setattr(settings, "workspace_root", str(tmp_path / "workspaces"))
    monkeypatch.setattr(ai_api, "configured_providers", lambda: {
        AIProviderName.OPENAI: True,
        AIProviderName.GEMINI: False,
    })
    monkeypatch.setattr(ai_api, "read_ai_configuration", lambda db: (AIProviderName.OPENAI, "mock-model"))
    monkeypatch.setattr(
        v1,
        "get_repository",
        lambda owner, name: {"full_name": f"{owner}/{name}", "default_branch": "main"},
    )
    monkeypatch.setattr(v1, "resolve_commit", lambda owner, name, ref: "a" * 40)
    monkeypatch.setattr(v1, "run_bandit", lambda workspace: [])

    def clone(github_url: str, commit_sha: str, workspace: Path) -> None:
        workspace.mkdir(parents=True, exist_ok=True)
        (workspace / "unsafe.py").write_text(
            'api_key = "VERY_SECRET_VALUE"\ndef unsafe(value):\n    return eval(value)\n',
            encoding="utf-8",
        )

    monkeypatch.setattr(v1, "clone_repository", clone)
    client = TestClient(app)
    created_repository = client.post(
        "/api/v1/repositories",
        json={"github_url": "https://github.com/acme/controlled"},
    )
    assert created_repository.status_code == 201
    repository_id = created_repository.json()["id"]
    created_analysis = client.post(
        f"/api/v1/repositories/{repository_id}/analyses",
        json={"commit_sha": "a1b2c3d"},
    )
    assert created_analysis.status_code == 202
    analysis_id = created_analysis.json()["id"]
    assert client.get(f"/api/v1/analyses/{analysis_id}").json()["status"] == "completed"
    return client, repository_id, analysis_id


def test_agent_runs_validate_structured_output_redact_context_and_persist_artifacts(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    provider = MockProvider()
    monkeypatch.setattr(agents, "get_provider", lambda selected: provider)
    client, repository_id, analysis_id = prepare_controlled_repository(monkeypatch, tmp_path)

    provider.output = AIOutput(
        summary="Found a logical issue in the controlled source.",
        findings=[
            {
                "title": "Potential unsafe dynamic evaluation",
                "description": "Untrusted input reaches eval.",
                "category": "bug",
                "severity": "high",
                "file_path": "unsafe.py",
                "line_start": 3,
                "line_end": 3,
                "confidence": 0.9,
            }
        ],
    )
    bug_run = client.post(
        f"/api/v1/repositories/{repository_id}/agent-runs",
        json={
            "agent_type": AgentType.BUG_DETECTION.value,
            "analysis_id": analysis_id,
            "selected_paths": ["unsafe.py"],
            "token_budget": 512,
        },
    )
    assert bug_run.status_code == 202
    bug_body = client.get(f"/api/v1/agent-runs/{bug_run.json()['id']}").json()
    assert bug_body["status"] == "completed"
    assert bug_body["result"]["summary"] == "Found a logical issue in the controlled source."
    assert bug_body["prompt_tokens"] == 41
    assert "VERY_SECRET_VALUE" not in provider.seen_prompt

    findings = client.get(f"/api/v1/analyses/{analysis_id}/findings").json()["items"]
    assert any(item["title"] == "Potential unsafe dynamic evaluation" for item in findings)

    provider.output = AIOutput(
        summary="Two focused pytest proposals.",
        tests=[GeneratedTest(file_path="tests/test_behavior.py", content="def test_example():\n    assert True\n")],
    )
    test_run = client.post(
        f"/api/v1/repositories/{repository_id}/agent-runs",
        json={"agent_type": AgentType.TEST_GENERATION.value, "analysis_id": analysis_id},
    )
    assert test_run.status_code == 202
    test_body = client.get(f"/api/v1/agent-runs/{test_run.json()['id']}").json()
    assert test_body["status"] == "completed"
    artifacts = client.get(f"/api/v1/analyses/{analysis_id}/tests")
    assert artifacts.status_code == 200
    assert artifacts.json()[0]["file_path"] == "tests/test_behavior.py"
    assert "assert True" in artifacts.json()[0]["content"]


def test_all_specialized_agents_accept_mocked_provider_responses(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    provider = MockProvider()
    provider.output = AIOutput(
        summary="Mocked response for a specialized agent.",
        answer="The repository context indicates the project uses Python.",
    )
    monkeypatch.setattr(agents, "get_provider", lambda selected: provider)
    client, repository_id, analysis_id = prepare_controlled_repository(monkeypatch, tmp_path)
    descriptors = client.get("/api/v1/agents").json()
    assert len(descriptors) == 8

    agent_types = [
        AgentType.REPOSITORY_UNDERSTANDING,
        AgentType.BUG_DETECTION,
        AgentType.CODE_FIXING,
        AgentType.SECURITY_ANALYSIS,
        AgentType.TEST_GENERATION,
        AgentType.CODE_OPTIMIZATION,
        AgentType.DOCUMENTATION,
        AgentType.REPOSITORY_CHAT,
    ]
    findings = client.get(f"/api/v1/analyses/{analysis_id}/findings").json()["items"]
    code_finding_id = next(item["id"] for item in findings if item["title"] == "Dangerous eval() call")
    for agent_type in agent_types:
        if agent_type == AgentType.CODE_FIXING:
            provider.output = AIOutput(
                summary="Mocked code-fix proposal.",
                unified_diff="--- a/unsafe.py\n+++ b/unsafe.py\n@@ -1 +1 @@\n-old\n+new\n",
            )
        else:
            provider.output = AIOutput(
                summary="Mocked response for a specialized agent.",
                answer="The repository context indicates the project uses Python.",
            )
        payload: dict[str, str] = {
            "agent_type": agent_type.value,
            "analysis_id": analysis_id,
        }
        if agent_type == AgentType.REPOSITORY_CHAT:
            payload["prompt"] = "What does this repository do?"
        if agent_type == AgentType.CODE_FIXING:
            payload["finding_id"] = code_finding_id
        created = client.post(
            f"/api/v1/repositories/{repository_id}/agent-runs",
            json=payload,
        )
        assert created.status_code == 202, created.text
        completed = client.get(f"/api/v1/agent-runs/{created.json()['id']}").json()
        assert completed["status"] == "completed", completed.get("error")
        assert completed["result"]["summary"].startswith("Mocked")


def test_code_fix_review_and_pr_draft_require_human_approval(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    provider = MockProvider()
    monkeypatch.setattr(agents, "get_provider", lambda selected: provider)
    client, repository_id, analysis_id = prepare_controlled_repository(monkeypatch, tmp_path)
    findings = client.get(f"/api/v1/analyses/{analysis_id}/findings").json()["items"]
    finding_id = next(item["id"] for item in findings if item["title"] == "Dangerous eval() call")
    provider.output = AIOutput(
        summary="This unsafe path must be rejected.",
        unified_diff="--- a/../../outside.py\n+++ b/../../outside.py\n@@ -1 +1 @@\n-old\n+new\n",
    )
    invalid_run = client.post(
        f"/api/v1/repositories/{repository_id}/agent-runs",
        json={
            "agent_type": AgentType.CODE_FIXING.value,
            "analysis_id": analysis_id,
            "finding_id": finding_id,
        },
    )
    invalid_result = client.get(f"/api/v1/agent-runs/{invalid_run.json()['id']}").json()
    assert invalid_result["status"] == "failed"
    assert "invalid relative path" in invalid_result["error"]

    provider.output = AIOutput(
        summary="Proposed a safe alternative.",
        unified_diff="--- a/unsafe.py\n+++ b/unsafe.py\n@@ -1 +1 @@\n-return eval(value)\n+return ast.literal_eval(value)\n",
    )
    run = client.post(
        f"/api/v1/repositories/{repository_id}/agent-runs",
        json={
            "agent_type": AgentType.CODE_FIXING.value,
            "analysis_id": analysis_id,
            "finding_id": finding_id,
        },
    )
    assert run.status_code == 202
    run_body = client.get(f"/api/v1/agent-runs/{run.json()['id']}").json()
    assert run_body["status"] == "completed", run_body.get("error")
    change_id = run_body["code_change_id"]
    assert change_id

    rejected = client.post(
        f"/api/v1/changes/{change_id}/pull-request-drafts",
        json={"title": "Fix dynamic evaluation", "body": "Review this proposal.", "base_branch": "main"},
    )
    assert rejected.status_code == 409

    reviewed = client.post(f"/api/v1/changes/{change_id}/review", json={"decision": "accepted"})
    assert reviewed.status_code == 200
    rejected_change = client.post(f"/api/v1/changes/{change_id}/review", json={"decision": "rejected"})
    assert rejected_change.status_code == 200
    assert rejected_change.json()["status"] == "rejected"
    reviewed = client.post(f"/api/v1/changes/{change_id}/review", json={"decision": "accepted"})
    assert reviewed.status_code == 200
    draft = client.post(
        f"/api/v1/changes/{change_id}/pull-request-drafts",
        json={"title": "Fix dynamic evaluation", "body": "Review this proposal.", "base_branch": "main"},
    )
    assert draft.status_code == 201
    assert draft.json()["status"] == "prepared"
    unconfirmed = client.post(
        f"/api/v1/pull-request-drafts/{draft.json()['id']}/approve",
        json={"confirm": False},
    )
    assert unconfirmed.status_code == 422
    approved = client.post(
        f"/api/v1/pull-request-drafts/{draft.json()['id']}/approve",
        json={"confirm": True},
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "approved_locally"


def test_agent_route_reports_missing_credentials_and_api_is_local_only(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    client, repository_id, analysis_id = prepare_controlled_repository(monkeypatch, tmp_path)
    monkeypatch.setattr(ai_api, "configured_providers", lambda: {
        AIProviderName.OPENAI: False,
        AIProviderName.GEMINI: False,
    })
    unavailable = client.post(
        f"/api/v1/repositories/{repository_id}/agent-runs",
        json={"agent_type": AgentType.REPOSITORY_CHAT.value, "prompt": "Explain the project", "analysis_id": analysis_id},
    )
    assert unavailable.status_code == 503
    remote_client = TestClient(app, client=("192.0.2.10", 12345))
    assert remote_client.get("/api/v1/health").status_code == 403
