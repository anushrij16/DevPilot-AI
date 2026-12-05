import os
import shutil
import subprocess
from pathlib import Path
from uuid import UUID

from app.core.config import get_settings


class WorkspaceError(RuntimeError):
    pass


def repository_workspace(repository_id: UUID) -> Path:
    root = Path(get_settings().workspace_root).resolve()
    root.mkdir(parents=True, exist_ok=True)
    workspace = (root / str(repository_id)).resolve()
    if workspace.parent != root:
        raise WorkspaceError("Workspace escaped the configured root")
    workspace.mkdir(parents=True, exist_ok=True)
    return workspace


def analysis_workspace(repository_id: UUID, analysis_id: UUID) -> Path:
    root = repository_workspace(repository_id)
    workspace = (root / "analyses" / str(analysis_id)).resolve()
    try:
        workspace.relative_to(root)
    except ValueError as exc:
        raise WorkspaceError("Analysis workspace escaped the repository boundary") from exc
    workspace.mkdir(parents=True, exist_ok=True)
    return workspace


def clone_repository(github_url: str, commit_sha: str, workspace: Path) -> None:
    if not github_url.startswith("https://github.com/") or " " in github_url:
        raise WorkspaceError("Only HTTPS GitHub repository URLs are permitted")
    git_executable = shutil.which("git")
    if not git_executable:
        raise WorkspaceError("Git executable is unavailable")
    if workspace.exists():
        shutil.rmtree(workspace)
    workspace.mkdir(parents=True, exist_ok=True)

    try:
        subprocess.run(
            [git_executable, "clone", "--depth", "1", github_url, str(workspace)],
            check=True,
            capture_output=True,
            timeout=180,
        )
        subprocess.run(
            [git_executable, "-C", str(workspace), "fetch", "--depth", "1", "origin", commit_sha],
            check=True,
            capture_output=True,
            timeout=180,
        )
        subprocess.run(
            [git_executable, "-C", str(workspace), "checkout", "--detach", commit_sha],
            check=True,
            capture_output=True,
            timeout=60,
        )
    except (subprocess.TimeoutExpired, subprocess.CalledProcessError, OSError) as exc:
        shutil.rmtree(workspace, ignore_errors=True)
        raise WorkspaceError("Repository clone or checkout failed") from exc


def safe_file_path(workspace: Path, relative_path: str) -> Path:
    if "\x00" in relative_path:
        raise WorkspaceError("Invalid file path")
    relative = Path(relative_path)
    if relative.is_absolute() or relative.drive or ".." in relative.parts:
        raise WorkspaceError("Path traversal is not permitted")

    root = workspace.resolve()
    candidate = root
    for part in relative.parts:
        candidate = candidate / part
        if candidate.is_symlink():
            raise WorkspaceError("Symbolic links are not permitted")
    candidate = candidate.resolve()
    try:
        candidate.relative_to(root)
    except ValueError as exc:
        raise WorkspaceError("Path traversal is not permitted") from exc
    if not candidate.is_file():
        raise WorkspaceError("Requested path is not a regular file")
    if candidate.stat().st_size > get_settings().max_file_size_bytes:
        raise WorkspaceError("File exceeds the preview size limit")
    return candidate


def iter_source_files(workspace: Path) -> list[Path]:
    files: list[Path] = []
    skipped_dirs = {".git", "node_modules", "vendor", ".venv", "dist", "build"}
    for current, dirs, names in os.walk(workspace, followlinks=False):
        dirs[:] = [name for name in dirs if name not in skipped_dirs]
        current_path = Path(current)
        for name in names:
            candidate = current_path / name
            if candidate.is_symlink():
                continue
            if candidate.suffix.lower() in {".py", ".pyi"}:
                try:
                    candidate.relative_to(workspace.resolve())
                    if candidate.stat().st_size <= get_settings().max_file_size_bytes:
                        files.append(candidate)
                except (OSError, ValueError):
                    continue
    return sorted(files)
