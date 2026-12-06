from pathlib import Path
import subprocess
import time
from types import SimpleNamespace
from uuid import UUID

import pytest
from fastapi.testclient import TestClient

from app import models
from app.core.config import get_settings
from app.db import SessionLocal, init_db
from app.integrations.ai import AIProviderError, GeminiProvider, OpenAIProvider, ProviderResponse, generate_with_retries
from app.main import app
from app.schemas import AIOutput, AIProviderName, AgentType, CodeEdit, GeneratedTest
from app.services.analysis import analyze_python_ast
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


def test_gemini_adapter_uses_simple_json_schema_and_bounded_output(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from google import genai
    from google.genai import types

    class MockModels:
        def generate_content(self, *, model: str, contents: str, config) -> object:
            assert model == "gemini-2.5-flash"
            assert contents == "prompt"
            assert config.response_mime_type == "application/json"
            schema = config.response_schema
            assert schema.type == types.Type.OBJECT
            properties = schema.properties
            assert properties["summary"].type == types.Type.STRING
            assert properties["findings"].type == types.Type.ARRAY
            assert properties["findings"].items.properties["category"].enum is None
            assert properties["findings"].max_items is None
            assert properties["tests"].items.properties.keys() == {"file_path", "content"}
            assert properties["code_edits"].items.properties.keys() == {
                "file_path",
                "line_start",
                "line_end",
                "old_text",
                "new_text",
            }
            assert properties["no_fix_needed"].type == types.Type.BOOLEAN
            assert config.max_output_tokens == 512
            assert config.system_instruction == "system"
            return type(
                "Response",
                (),
                {
                    "text": '{"summary":"valid","findings":[],"tests":[],"recommendations":[]}',
                    "usage_metadata": type(
                        "Usage",
                        (),
                        {"prompt_token_count": 12, "candidates_token_count": 5},
                    )(),
                },
            )()

    class MockClient:
        def __init__(self, *, api_key: str, http_options) -> None:
            assert api_key == "synthetic-test-key"
            self.models = MockModels()

    monkeypatch.setattr(get_settings(), "gemini_api_key", "synthetic-test-key")
    monkeypatch.setattr(genai, "Client", MockClient)

    response = GeminiProvider().generate("system", "prompt", "gemini-2.5-flash")

    assert response.text.startswith('{"summary":"valid"')
    assert (response.prompt_tokens, response.completion_tokens) == (12, 5)


@pytest.fixture(autouse=True)
def clean_ai_database(test_database_guard) -> None:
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


class MockProvider:
    def __init__(self) -> None:
        self.output = AIOutput(summary="Mocked structured response")
        self.seen_prompt = ""

    def generate(self, system_prompt: str, user_prompt: str, model: str) -> ProviderResponse:
        assert "untrusted data" in system_prompt
        assert "unified_diff (string or null)" in system_prompt
        assert "critical|high|medium|low|info" in system_prompt
        self.seen_prompt = user_prompt
        return ProviderResponse(
            text=self.output.model_dump_json(),
            prompt_tokens=41,
            completion_tokens=17,
        )


def test_provider_repairs_invalid_json_and_aggregates_usage(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class FlakyProvider:
        calls = 0
        prompts: list[str] = []

        def generate(self, system_prompt: str, user_prompt: str, model: str) -> ProviderResponse:
            self.calls += 1
            self.prompts.append(user_prompt)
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
    assert "Validation feedback" in provider.prompts[1]
    assert "not json" not in provider.prompts[1]
    assert output.summary == "valid"
    assert (prompt_tokens, completion_tokens) == (8, 4)


def test_structured_output_retry_exhaustion_preserves_known_usage(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class InvalidProvider:
        calls = 0

        def generate(self, system_prompt: str, user_prompt: str, model: str) -> ProviderResponse:
            self.calls += 1
            return ProviderResponse(text="not json", prompt_tokens=7, completion_tokens=3)

    provider = InvalidProvider()
    monkeypatch.setattr(get_settings(), "ai_max_retries", 1)
    monkeypatch.setattr(time, "sleep", lambda seconds: None)

    with pytest.raises(AIProviderError, match="bounded repair attempts") as error:
        generate_with_retries(provider, "system", "request", "mock-model")

    assert provider.calls == 2
    assert (error.value.prompt_tokens, error.value.completion_tokens) == (14, 6)


def test_failed_agent_run_persists_usage_from_bounded_repairs(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    class InvalidProvider:
        def generate(self, system_prompt: str, user_prompt: str, model: str) -> ProviderResponse:
            return ProviderResponse(text="not json", prompt_tokens=7, completion_tokens=3)

    provider = InvalidProvider()
    monkeypatch.setattr(agents, "get_provider", lambda selected: provider)
    monkeypatch.setattr(get_settings(), "ai_max_retries", 1)
    monkeypatch.setattr(time, "sleep", lambda seconds: None)
    client, repository_id, analysis_id = prepare_controlled_repository(monkeypatch, tmp_path)
    created = client.post(
        f"/api/v1/repositories/{repository_id}/agent-runs",
        json={
            "agent_type": AgentType.REPOSITORY_CHAT.value,
            "analysis_id": analysis_id,
            "prompt": "Summarize this repository.",
        },
    )
    run = client.get(f"/api/v1/agent-runs/{created.json()['id']}").json()

    assert run["status"] == "failed"
    assert run["prompt_tokens"] == 14
    assert run["completion_tokens"] == 6
    assert "bounded repair attempts" in run["error"]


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
        subprocess.run(
            ["git", "-C", str(workspace), "init", "--quiet"],
            check=True,
            capture_output=True,
            text=True,
        )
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


def test_agent_context_rejects_sensitive_dependency_and_build_paths(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    import uuid

    client, repository_id, analysis_id = prepare_controlled_repository(monkeypatch, tmp_path)
    repo_id = uuid.UUID(repository_id)
    analysis_uuid = uuid.UUID(analysis_id)
    workspace = agents.analysis_workspace(repo_id, analysis_uuid)
    excluded_paths = [
        ".env.py",
        "credentials.json",
        "secrets.yaml",
        "Node_Modules/pkg/index.py",
        "DIST/generated.py",
        ".venv/lib/site.py",
        "coverage/results.py",
    ]
    for relative_path in excluded_paths:
        file_path = workspace.joinpath(*relative_path.split("/"))
        file_path.parent.mkdir(parents=True, exist_ok=True)
        file_path.write_text("synthetic context", encoding="utf-8")

    with SessionLocal() as db:
        repository = db.get(models.Repository, repo_id)
        assert repository is not None
        candidates = agents._candidate_paths(workspace)
        assert candidates == ["unsafe.py"]
        for relative_path in excluded_paths:
            with pytest.raises(agents.AgentExecutionError, match="cannot be added to AI context"):
                agents._build_repository_context(
                    db,
                    repository,
                    analysis_uuid,
                    [relative_path],
                    token_budget=512,
                )


def test_generated_tests_allow_nested_repository_test_directories(tmp_path: Path) -> None:
    nested_test = AIOutput(
        summary="Generated test proposal.",
        tests=[
            {
                "file_path": "backend/tests/test_workspace_proposal.py",
                "content": "def test_placeholder():\n    assert True\n",
            }
        ],
    )
    agents._validate_generated_paths(nested_test, tmp_path, AgentType.TEST_GENERATION, None)

    misplaced_test = AIOutput(
        summary="Generated test proposal.",
        tests=[
            {
                "file_path": "backend/docs/test_workspace_proposal.py",
                "content": "def test_placeholder():\n    assert True\n",
            }
        ],
    )
    with pytest.raises(agents.AgentExecutionError, match="relative tests/\\*\\.py path"):
        agents._validate_generated_paths(misplaced_test, tmp_path, AgentType.TEST_GENERATION, None)


def test_generated_test_validation_checks_syntax_and_imported_signature(tmp_path: Path) -> None:
    source_path = tmp_path / "backend" / "app" / "services" / "workspace.py"
    source_path.parent.mkdir(parents=True)
    source_path.write_text(
        "def clone_repository(github_url, commit_sha, workspace):\n    pass\n",
        encoding="utf-8",
    )
    valid_test = AIOutput(
        summary="Valid test proposal.",
        tests=[
            {
                "file_path": "backend/tests/test_workspace_generated.py",
                "content": (
                    "from app.services.workspace import clone_repository\n"
                    "def test_clone_repository():\n"
                    "    clone_repository('https://github.com/acme/repo', 'abc123', 'workspace')\n"
                ),
            }
        ],
    )
    agents._validate_generated_paths(valid_test, tmp_path, AgentType.TEST_GENERATION, None)

    wrong_signature = AIOutput(
        summary="Invalid test proposal.",
        tests=[
            {
                "file_path": "backend/tests/test_workspace_generated.py",
                "content": (
                    "from app.services.workspace import clone_repository\n"
                    "def test_clone_repository():\n"
                    "    clone_repository('https://github.com/acme/repo', 'workspace')\n"
                ),
            }
        ],
    )
    with pytest.raises(agents.AgentExecutionError, match="omits required parameters"):
        agents._validate_generated_paths(wrong_signature, tmp_path, AgentType.TEST_GENERATION, None)

    invalid_syntax = AIOutput(
        summary="Invalid test proposal.",
        tests=[
            {
                "file_path": "backend/tests/test_workspace_generated.py",
                "content": "def test_clone_repository(:\n    pass\n",
            }
        ],
    )
    with pytest.raises(agents.AgentExecutionError, match="not valid Python syntax"):
        agents._validate_generated_paths(invalid_syntax, tmp_path, AgentType.TEST_GENERATION, None)


def test_generated_test_context_prioritizes_selected_ast_signatures(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    client, repository_id, analysis_id = prepare_controlled_repository(monkeypatch, tmp_path)
    import uuid

    with SessionLocal() as db:
        repository = db.get(models.Repository, uuid.UUID(repository_id))
        assert repository is not None
        context = agents._build_repository_context(
            db,
            repository,
            uuid.UUID(analysis_id),
            ["unsafe.py"],
            token_budget=512,
            include_signatures=True,
        )

    assert "unsafe.py: def unsafe(value)" in context
    assert context.index("Selected Python callable signatures") < context.index("--- UNTRUSTED FILE")
    assert "VERY_SECRET_VALUE" not in context


def test_code_fix_diff_is_checked_without_modifying_snapshot(tmp_path: Path) -> None:
    source = tmp_path / "sample.py"
    source.write_text("value = 1\n", encoding="utf-8")
    valid_diff = AIOutput(
        summary="Review-only diff.",
        unified_diff="--- a/sample.py\n+++ b/sample.py\n@@ -1 +1 @@\n-value = 1\n+value = 2\n",
    )
    finding = SimpleNamespace(file_path="sample.py")

    agents._validate_generated_paths(valid_diff, tmp_path, AgentType.CODE_FIXING, finding)
    assert source.read_text(encoding="utf-8") == "value = 1\n"

    invalid_diff = AIOutput(
        summary="Review-only diff.",
        unified_diff="--- a/sample.py\n+++ b/sample.py\n@@ -1 +1 @@\n-value = missing\n+value = 2\n",
    )
    with pytest.raises(agents.AgentExecutionError, match="does not apply"):
        agents._validate_generated_paths(invalid_diff, tmp_path, AgentType.CODE_FIXING, finding)
    assert source.read_text(encoding="utf-8") == "value = 1\n"


def test_structured_code_edit_builds_deterministic_diff_and_checks_context(
    tmp_path: Path,
) -> None:
    source = tmp_path / "sample.py"
    source.write_text("before = 0\nvalue = 1\nafter = 2\n", encoding="utf-8")
    finding = SimpleNamespace(file_path="sample.py", line_start=2, line_end=2)
    output = AIOutput(
        summary="Replace the selected value.",
        code_edits=[
            CodeEdit(
                file_path="sample.py",
                line_start=2,
                line_end=2,
                old_text="value = 1",
                new_text="value = 2",
            )
        ],
    )

    agents._materialize_code_edit_diff(output, tmp_path, finding)
    agents._validate_generated_paths(output, tmp_path, AgentType.CODE_FIXING, finding)

    assert output.unified_diff == (
        "--- a/sample.py\n"
        "+++ b/sample.py\n"
        "@@ -1,3 +1,3 @@\n"
        " before = 0\n"
        "-value = 1\n"
        "+value = 2\n"
        " after = 2\n"
    )
    assert source.read_text(encoding="utf-8") == "before = 0\nvalue = 1\nafter = 2\n"

    wrong_context = AIOutput(
        summary="Wrong source context.",
        code_edits=[
            CodeEdit(
                file_path="sample.py",
                line_start=2,
                line_end=2,
                old_text="value = missing",
                new_text="value = 2",
            )
        ],
    )
    with pytest.raises(agents.AgentExecutionError, match="source context"):
        agents._materialize_code_edit_diff(wrong_context, tmp_path, finding)
    assert source.read_text(encoding="utf-8") == "before = 0\nvalue = 1\nafter = 2\n"


def test_controlled_eval_finding_produces_valid_unapplied_code_edit(
    tmp_path: Path,
) -> None:
    source = tmp_path / "unsafe.py"
    original = "import ast\n\ndef parse_value(source):\n    return eval(source)\n"
    source.write_text(original, encoding="utf-8")

    finding_data = next(
        finding
        for finding in analyze_python_ast(tmp_path)
        if finding["title"] == "Dangerous eval() call"
    )
    finding = SimpleNamespace(**finding_data)
    output = AIOutput(
        summary="Restrict parsing to Python literals.",
        code_edits=[
            CodeEdit(
                file_path="unsafe.py",
                line_start=4,
                line_end=4,
                old_text="    return eval(source)",
                new_text="    return ast.literal_eval(source)",
            )
        ],
    )

    agents._materialize_code_edit_diff(output, tmp_path, finding)
    agents._validate_generated_paths(output, tmp_path, AgentType.CODE_FIXING, finding)

    assert output.unified_diff == (
        "--- a/unsafe.py\n"
        "+++ b/unsafe.py\n"
        "@@ -1,4 +1,4 @@\n"
        " import ast\n"
        " \n"
        " def parse_value(source):\n"
        "-    return eval(source)\n"
        "+    return ast.literal_eval(source)\n"
    )
    assert source.read_text(encoding="utf-8") == original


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
                code_edits=[
                    CodeEdit(
                        file_path="unsafe.py",
                        line_start=3,
                        line_end=3,
                        old_text="    return eval(value)",
                        new_text="    return value",
                    )
                ],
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
        if agent_type == AgentType.CODE_FIXING:
            assert "code_edits" in provider.seen_prompt
            assert completed["result"]["unified_diff"].startswith("--- a/unsafe.py\n+++ b/unsafe.py\n")


def test_code_fixing_without_a_diff_fails_instead_of_reporting_success(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    provider = MockProvider()
    provider.output = AIOutput(summary="A patch was proposed.")
    monkeypatch.setattr(agents, "get_provider", lambda selected: provider)
    client, repository_id, analysis_id = prepare_controlled_repository(monkeypatch, tmp_path)
    findings = client.get(f"/api/v1/analyses/{analysis_id}/findings").json()["items"]
    finding_id = next(item["id"] for item in findings if item["title"] == "Dangerous eval() call")

    created = client.post(
        f"/api/v1/repositories/{repository_id}/agent-runs",
        json={
            "agent_type": AgentType.CODE_FIXING.value,
            "analysis_id": analysis_id,
            "finding_id": finding_id,
        },
    )
    assert created.status_code == 202
    result = client.get(f"/api/v1/agent-runs/{created.json()['id']}").json()

    assert result["status"] == "failed"
    assert result["error"] == "Code Fixing Agent returned neither a proposed edit nor a no-fix response"
    assert result["code_change_id"] is None

    provider.output = AIOutput(summary="No actionable patch is justified.", no_fix_needed=True)
    no_fix = client.post(
        f"/api/v1/repositories/{repository_id}/agent-runs",
        json={
            "agent_type": AgentType.CODE_FIXING.value,
            "analysis_id": analysis_id,
            "finding_id": finding_id,
        },
    )
    no_fix_result = client.get(f"/api/v1/agent-runs/{no_fix.json()['id']}").json()
    assert no_fix_result["status"] == "completed"
    assert no_fix_result["result"]["no_fix_needed"] is True
    assert no_fix_result["code_change_id"] is None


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
        code_edits=[
            CodeEdit(
                file_path="unsafe.py",
                line_start=3,
                line_end=3,
                old_text="    return eval(value)",
                new_text="    return value",
            )
        ],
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
    accepted_change_id = run_body["code_change_id"]
    assert accepted_change_id

    provider.output = AIOutput(
        summary="A distinct alternative for human review.",
        code_edits=[
            CodeEdit(
                file_path="unsafe.py",
                line_start=3,
                line_end=3,
                old_text="    return eval(value)",
                new_text="    return str(value)",
            )
        ],
    )
    second_run = client.post(
        f"/api/v1/repositories/{repository_id}/agent-runs",
        json={
            "agent_type": AgentType.CODE_FIXING.value,
            "analysis_id": analysis_id,
            "finding_id": finding_id,
        },
    )
    second_result = client.get(f"/api/v1/agent-runs/{second_run.json()['id']}").json()
    assert second_result["status"] == "completed", second_result.get("error")
    rejected_change_id = second_result["code_change_id"]
    assert rejected_change_id and rejected_change_id != accepted_change_id
    assert second_result["result"]["unified_diff"] != run_body["result"]["unified_diff"]

    rejected = client.post(
        f"/api/v1/changes/{rejected_change_id}/pull-request-drafts",
        json={"title": "Fix dynamic evaluation", "body": "Review this proposal.", "base_branch": "main"},
    )
    assert rejected.status_code == 409

    accepted = client.post(
        f"/api/v1/changes/{accepted_change_id}/review",
        json={"decision": "accepted"},
    )
    rejected_change = client.post(
        f"/api/v1/changes/{rejected_change_id}/review",
        json={"decision": "rejected"},
    )
    assert accepted.status_code == 200
    assert accepted.json()["status"] == "accepted"
    assert rejected_change.status_code == 200
    assert rejected_change.json()["status"] == "rejected"
    source = agents.analysis_workspace(UUID(repository_id), UUID(analysis_id)) / "unsafe.py"
    assert source.read_text(encoding="utf-8") == (
        'api_key = "VERY_SECRET_VALUE"\ndef unsafe(value):\n    return eval(value)\n'
    )

    draft = client.post(
        f"/api/v1/changes/{accepted_change_id}/pull-request-drafts",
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
