import ast
import hashlib
import json
import subprocess
import sys
from pathlib import Path

from app.services.workspace import iter_source_files


class AnalysisToolError(RuntimeError):
    pass


def _finding(
    title: str,
    description: str,
    category: str,
    severity: str,
    file_path: str | None,
    line_start: int | None,
    line_end: int | None,
    confidence: float,
) -> dict:
    fingerprint_source = f"{title}|{category}|{file_path}|{line_start}|{description}"
    fingerprint = hashlib.sha256(fingerprint_source.encode("utf-8")).hexdigest()
    return {
        "title": title,
        "description": description,
        "category": category,
        "severity": severity,
        "file_path": file_path,
        "line_start": line_start,
        "line_end": line_end,
        "confidence": confidence,
        "fingerprint": fingerprint,
    }


def analyze_python_ast(workspace: Path) -> list[dict]:
    findings: list[dict] = []
    for path in iter_source_files(workspace):
        relative = path.relative_to(workspace).as_posix()
        try:
            source = path.read_text(encoding="utf-8", errors="replace")
            tree = ast.parse(source, filename=relative)
        except (SyntaxError, UnicodeDecodeError) as exc:
            line = getattr(exc, "lineno", None)
            findings.append(
                _finding(
                    "Python syntax error",
                    str(exc),
                    "bug",
                    "high",
                    relative,
                    line,
                    line,
                    1.0,
                )
            )
            continue

        for node in ast.walk(tree):
            if isinstance(node, ast.ExceptHandler) and node.type is None:
                findings.append(
                    _finding(
                        "Bare except handler",
                        "A bare except catches BaseException and may hide fatal errors.",
                        "bug",
                        "medium",
                        relative,
                        node.lineno,
                        getattr(node, "end_lineno", node.lineno),
                        0.95,
                    )
                )
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
                if node.func.id in {"eval", "exec"}:
                    findings.append(
                        _finding(
                            f"Dangerous {node.func.id}() call",
                            f"Calling {node.func.id}() can execute attacker-controlled input.",
                            "security",
                            "high",
                            relative,
                            node.lineno,
                            getattr(node, "end_lineno", node.lineno),
                            0.99,
                        )
                    )
            if isinstance(node, ast.Assert):
                findings.append(
                    _finding(
                        "Assert used for runtime validation",
                        "Assertions may be disabled with Python optimization and are unsuitable for input validation.",
                        "bug",
                        "low",
                        relative,
                        node.lineno,
                        getattr(node, "end_lineno", node.lineno),
                        0.8,
                    )
                )
    return findings


def run_bandit(workspace: Path) -> list[dict]:
    try:
        result = subprocess.run(
            [
                sys.executable,
                "-m",
                "bandit",
                "-f",
                "json",
                "-r",
                str(workspace),
                "-x",
                ".git,node_modules,vendor,.venv,venv,dist,build,__pycache__",
                "-q",
            ],
            check=False,
            capture_output=True,
            text=True,
            timeout=180,
        )
        payload = json.loads(result.stdout or "{}")
    except (OSError, subprocess.TimeoutExpired, json.JSONDecodeError) as exc:
        raise AnalysisToolError("Bandit security scan could not be completed") from exc
    if not isinstance(payload, dict) or not isinstance(payload.get("results"), list):
        raise AnalysisToolError("Bandit returned an invalid scan result")
    if payload.get("errors"):
        raise AnalysisToolError("Bandit reported errors while scanning the repository")

    severity_map = {
        "CRITICAL": "critical",
        "HIGH": "high",
        "MEDIUM": "medium",
        "LOW": "low",
        "INFO": "info",
    }
    findings: list[dict] = []
    for item in payload.get("results", []):
        line = item.get("line_number")
        relative = item.get("filename")
        if isinstance(relative, str):
            try:
                relative = str(Path(relative).resolve().relative_to(workspace.resolve())).replace("\\", "/")
            except ValueError:
                relative = None
        severity = severity_map.get(str(item.get("issue_severity", "MEDIUM")).upper(), "medium")
        confidence_map = {"HIGH": 0.95, "MEDIUM": 0.75, "LOW": 0.55, "UNDEFINED": 0.5}
        confidence = confidence_map.get(str(item.get("issue_confidence", "MEDIUM")).upper(), 0.75)
        findings.append(
            _finding(
                str(item.get("issue_text", "Bandit security finding")),
                f"Bandit test {item.get('test_id', 'unknown')}: {item.get('issue_text', '')}",
                "security",
                severity,
                relative,
                line,
                line,
                confidence,
            )
        )
    return findings
