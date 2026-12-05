from pathlib import Path

import pytest

import app.services.analysis as analysis
from app.services.analysis import AnalysisToolError, analyze_python_ast, run_bandit
from app.services.workspace import WorkspaceError, safe_file_path


def test_ast_analysis_flags_eval_bare_except_and_assert(tmp_path: Path) -> None:
    (tmp_path / "unsafe.py").write_text(
        "try:\n"
        "    value = eval(input())\n"
        "except:\n"
        "    assert value\n",
        encoding="utf-8",
    )

    findings = analyze_python_ast(tmp_path)

    titles = {finding["title"] for finding in findings}
    assert "Bare except handler" in titles
    assert "Dangerous eval() call" in titles
    assert "Assert used for runtime validation" in titles


def test_safe_file_path_rejects_traversal(tmp_path: Path) -> None:
    try:
        safe_file_path(tmp_path, "../outside.py")
    except WorkspaceError:
        return
    raise AssertionError("Path traversal should be rejected")


def test_bandit_execution_failure_is_not_reported_as_clean_scan(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    def blocked_process(*args, **kwargs):
        raise OSError("execution blocked")

    monkeypatch.setattr(analysis.subprocess, "run", blocked_process)

    with pytest.raises(AnalysisToolError, match="could not be completed"):
        analysis.run_bandit(tmp_path)


def test_bandit_detects_a_controlled_unsafe_python_fixture(tmp_path: Path) -> None:
    (tmp_path / "unsafe.py").write_text(
        "def run(command):\n"
        "    import subprocess\n"
        "    return subprocess.call(command, shell=True)\n",
        encoding="utf-8",
    )

    findings = run_bandit(tmp_path)

    assert findings
    assert any("subprocess" in finding["title"].lower() for finding in findings)
