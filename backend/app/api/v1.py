import logging
import os
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db import get_db
from app.integrations.github import GitHubAPIError, get_repository, resolve_commit
from app.models import (
    Analysis,
    AnalysisStatus,
    AgentRun,
    ChangeStatus,
    CodeChange,
    Finding,
    Repository,
    Severity,
)
from app.schemas import (
    AnalysisCreate,
    AnalysisRead,
    ChangeReview,
    CodeChangeRead,
    DashboardOverview,
    DashboardStats,
    FilePreview,
    FindingRead,
    HealthResponse,
    Page,
    AgentRunRead,
    RepositoryCreate,
    RepositoryRead,
)
from app.services.analysis import AnalysisToolError, analyze_python_ast, run_bandit
from app.services.workspace import (
    WorkspaceError,
    analysis_workspace,
    clone_repository,
    repository_workspace,
    safe_file_path,
)

router = APIRouter(prefix="/api/v1")
logger = logging.getLogger(__name__)


@router.get("/health", response_model=HealthResponse, tags=["system"])
async def health() -> HealthResponse:
    return HealthResponse(status="ok", service=get_settings().app_name)


def _parse_cursor(cursor: str | None) -> int:
    if cursor is None:
        return 0
    try:
        value = int(cursor)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid pagination cursor") from exc
    if value < 0:
        raise HTTPException(status_code=400, detail="Invalid pagination cursor")
    return value


def _repository_owner_name(github_url: str) -> tuple[str, str]:
    path = github_url.path.strip("/").removesuffix(".git")
    owner, name = path.split("/")
    return owner, name


@router.post(
    "/repositories",
    response_model=RepositoryRead,
    status_code=status.HTTP_201_CREATED,
    tags=["repositories"],
)
def create_repository(payload: RepositoryCreate, db: Session = Depends(get_db)) -> RepositoryRead:
    owner, name = _repository_owner_name(payload.github_url)
    try:
        metadata = get_repository(owner, name)
    except GitHubAPIError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    full_name = metadata.get("full_name")
    default_branch = metadata.get("default_branch")
    if not isinstance(full_name, str) or not isinstance(default_branch, str):
        raise HTTPException(status_code=502, detail="GitHub returned incomplete repository metadata")
    returned_owner, separator, returned_name = full_name.partition("/")
    if (
        not separator
        or returned_owner.lower() != owner.lower()
        or returned_name.lower() != name.removesuffix(".git").lower()
    ):
        raise HTTPException(status_code=502, detail="GitHub returned metadata for a different repository")

    existing = db.query(Repository).filter(Repository.full_name == full_name).first()
    if existing:
        raise HTTPException(status_code=409, detail="Repository is already registered")

    repository = Repository(
        id=uuid.uuid4(),
        full_name=full_name,
        github_url=f"https://github.com/{full_name}",
        default_branch=default_branch,
    )
    db.add(repository)
    db.commit()
    db.refresh(repository)
    return RepositoryRead.model_validate(repository)


@router.get("/repositories", response_model=Page[RepositoryRead], tags=["repositories"])
def list_repositories(
    limit: int = Query(default=25, ge=1, le=100),
    cursor: str | None = None,
    db: Session = Depends(get_db),
) -> Page[RepositoryRead]:
    offset = _parse_cursor(cursor)
    rows = (
        db.query(Repository)
        .order_by(Repository.created_at.desc(), Repository.id.desc())
        .offset(offset)
        .limit(limit + 1)
        .all()
    )
    has_next = len(rows) > limit
    items = rows[:limit]
    return Page(
        items=[RepositoryRead.model_validate(row) for row in items],
        next_cursor=str(offset + limit) if has_next else None,
    )


@router.get("/repositories/{repository_id}", response_model=RepositoryRead, tags=["repositories"])
def get_repository_record(repository_id: uuid.UUID, db: Session = Depends(get_db)) -> RepositoryRead:
    repository = db.get(Repository, repository_id)
    if not repository:
        raise HTTPException(status_code=404, detail="Repository not found")
    return RepositoryRead.model_validate(repository)


@router.delete("/repositories/{repository_id}", status_code=204, tags=["repositories"])
def delete_repository(repository_id: uuid.UUID, db: Session = Depends(get_db)) -> None:
    repository = db.get(Repository, repository_id)
    if not repository:
        raise HTTPException(status_code=404, detail="Repository not found")
    db.delete(repository)
    db.commit()
    try:
        shutil.rmtree(repository_workspace(repository_id))
    except FileNotFoundError:
        return
    except OSError:
        logger.exception("Could not remove workspace for deleted repository %s", repository_id)


def run_repository_analysis(
    repository_id: uuid.UUID,
    analysis_id: uuid.UUID,
    requested_commit: str | None,
) -> None:
    from app.db import SessionLocal

    db = SessionLocal()
    try:
        repository = db.get(Repository, repository_id)
        analysis = db.get(Analysis, analysis_id)
        if not repository or not analysis:
            return
        analysis.status = AnalysisStatus.RUNNING
        analysis.started_at = datetime.now(timezone.utc)
        db.commit()

        owner, name = _repository_owner_name_str(repository.full_name)
        ref = requested_commit or repository.default_branch or "HEAD"
        commit_sha = resolve_commit(owner, name, ref)

        workspace = analysis_workspace(repository_id, analysis_id)
        clone_repository(repository.github_url, commit_sha, workspace)

        results = analyze_python_ast(workspace)
        results.extend(run_bandit(workspace))
        unique: dict[str, dict] = {}
        for result in results:
            unique[result["fingerprint"]] = result

        for result in unique.values():
            db.add(
                Finding(
                    id=uuid.uuid4(),
                    analysis_id=analysis_id,
                    title=result["title"],
                    description=result["description"],
                    category=result["category"],
                    severity=Severity(result["severity"]),
                    file_path=result["file_path"],
                    line_start=result["line_start"],
                    line_end=result["line_end"],
                    confidence=result["confidence"],
                    fingerprint=result["fingerprint"],
                )
            )

        category_counts = {"bug": 0, "security": 0}
        for result in unique.values():
            category_counts[result["category"]] = category_counts.get(result["category"], 0) + 1
        analysis.commit_sha = commit_sha
        analysis.status = AnalysisStatus.COMPLETED
        analysis.summary = (
            f"{len(unique)} findings: {category_counts['bug']} bugs, "
            f"{category_counts['security']} security findings"
        )
        analysis.completed_at = datetime.now(timezone.utc)
        db.commit()
    except (GitHubAPIError, WorkspaceError, AnalysisToolError) as exc:
        db.rollback()
        analysis = db.get(Analysis, analysis_id)
        if analysis:
            analysis.status = AnalysisStatus.FAILED
            analysis.summary = f"Analysis failed: {exc}"
            analysis.completed_at = datetime.now(timezone.utc)
            db.commit()
        logger.warning("Analysis %s failed: %s", analysis_id, exc)
    except Exception as exc:
        db.rollback()
        analysis = db.get(Analysis, analysis_id)
        if analysis:
            analysis.status = AnalysisStatus.FAILED
            analysis.summary = f"Analysis failed ({type(exc).__name__})"
            analysis.completed_at = datetime.now(timezone.utc)
            db.commit()
        logger.exception("Analysis %s failed unexpectedly", analysis_id)
    finally:
        db.close()


def _repository_owner_name_str(full_name: str) -> tuple[str, str]:
    owner, name = full_name.split("/", 1)
    return owner, name


@router.post(
    "/repositories/{repository_id}/analyses",
    response_model=AnalysisRead,
    status_code=status.HTTP_202_ACCEPTED,
    tags=["analyses"],
)
def create_analysis(
    repository_id: uuid.UUID,
    payload: AnalysisCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> AnalysisRead:
    repository = db.get(Repository, repository_id)
    if not repository:
        raise HTTPException(status_code=404, detail="Repository not found")
    active_analysis = (
        db.query(Analysis)
        .filter(
            Analysis.repository_id == repository_id,
            Analysis.status.in_([AnalysisStatus.QUEUED, AnalysisStatus.RUNNING]),
        )
        .first()
    )
    if active_analysis:
        raise HTTPException(status_code=409, detail="A repository analysis is already queued or running")
    analysis = Analysis(
        id=uuid.uuid4(),
        repository_id=repository_id,
        status=AnalysisStatus.QUEUED,
        commit_sha=payload.commit_sha,
    )
    db.add(analysis)
    db.commit()
    db.refresh(analysis)
    background_tasks.add_task(
        run_repository_analysis,
        repository_id,
        analysis.id,
        payload.commit_sha,
    )
    return AnalysisRead.model_validate(analysis)


@router.get("/analyses/{analysis_id}", response_model=AnalysisRead, tags=["analyses"])
def get_analysis(analysis_id: uuid.UUID, db: Session = Depends(get_db)) -> AnalysisRead:
    analysis = db.get(Analysis, analysis_id)
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")
    return AnalysisRead.model_validate(analysis)


@router.get(
    "/analyses/{analysis_id}/findings",
    response_model=Page[FindingRead],
    tags=["findings"],
)
def list_findings(
    analysis_id: uuid.UUID,
    limit: int = Query(default=25, ge=1, le=100),
    cursor: str | None = None,
    db: Session = Depends(get_db),
) -> Page[FindingRead]:
    if not db.get(Analysis, analysis_id):
        raise HTTPException(status_code=404, detail="Analysis not found")
    offset = _parse_cursor(cursor)
    rows = (
        db.query(Finding)
        .filter(Finding.analysis_id == analysis_id)
        .order_by(Finding.severity.desc(), Finding.created_at.asc(), Finding.id.asc())
        .offset(offset)
        .limit(limit + 1)
        .all()
    )
    has_next = len(rows) > limit
    items = rows[:limit]
    return Page(
        items=[FindingRead.model_validate(row) for row in items],
        next_cursor=str(offset + limit) if has_next else None,
    )


@router.post(
    "/findings/{finding_id}/changes",
    response_model=CodeChangeRead,
    status_code=status.HTTP_202_ACCEPTED,
    tags=["changes"],
)
def request_code_change(finding_id: uuid.UUID, db: Session = Depends(get_db)) -> CodeChangeRead:
    finding = db.get(Finding, finding_id)
    if not finding:
        raise HTTPException(status_code=404, detail="Finding not found")
    existing = db.query(CodeChange).filter(CodeChange.finding_id == finding_id).first()
    if existing:
        return CodeChangeRead.model_validate(existing)
    raise HTTPException(
        status_code=409,
        detail=(
            "No AI-generated proposal exists for this finding. "
            "Use the Code Fixing Agent through POST /api/v1/repositories/{repository_id}/agent-runs."
        ),
    )


@router.post("/changes/{change_id}/review", response_model=CodeChangeRead, tags=["changes"])
def review_code_change(
    change_id: uuid.UUID,
    payload: ChangeReview,
    db: Session = Depends(get_db),
) -> CodeChangeRead:
    change = db.get(CodeChange, change_id)
    if not change:
        raise HTTPException(status_code=404, detail="Code change not found")
    change.status = (
        ChangeStatus.ACCEPTED if payload.decision.value == "accepted" else ChangeStatus.REJECTED
    )
    db.commit()
    db.refresh(change)
    return CodeChangeRead.model_validate(change)


@router.get("/dashboard/stats", response_model=DashboardStats, tags=["dashboard"])
def dashboard_stats(db: Session = Depends(get_db)) -> DashboardStats:
    statement = select(
        select(func.count(Repository.id)).scalar_subquery().label("repositories"),
        select(func.count(Analysis.id)).scalar_subquery().label("analyses"),
        select(func.count(Analysis.id))
        .where(Analysis.status == AnalysisStatus.COMPLETED)
        .scalar_subquery()
        .label("completed_analyses"),
        select(func.count(Analysis.id))
        .where(Analysis.status == AnalysisStatus.FAILED)
        .scalar_subquery()
        .label("failed_analyses"),
        select(func.count(Finding.id)).scalar_subquery().label("findings"),
        select(func.count(Finding.id))
        .where(Finding.category == "bug")
        .scalar_subquery()
        .label("bugs"),
        select(func.count(Finding.id))
        .where(Finding.category == "security")
        .scalar_subquery()
        .label("security_findings"),
        select(func.count(Finding.id))
        .where(Finding.severity == Severity.CRITICAL)
        .scalar_subquery()
        .label("critical_findings"),
        select(func.count(Finding.id))
        .where(Finding.severity == Severity.HIGH)
        .scalar_subquery()
        .label("high_findings"),
    )
    counts = db.execute(statement).one()._mapping
    return DashboardStats(
        **counts,
    )


@router.get("/dashboard/overview", response_model=DashboardOverview, tags=["dashboard"])
def dashboard_overview(db: Session = Depends(get_db)) -> DashboardOverview:
    repositories = (
        db.query(Repository)
        .order_by(Repository.created_at.desc(), Repository.id.desc())
        .limit(25)
        .all()
    )
    repository_ids = [repository.id for repository in repositories]
    latest_analyses: dict[uuid.UUID, Analysis] = {}
    if repository_ids:
        ranked_analyses = (
            db.query(
                Analysis.id.label("analysis_id"),
                func.row_number()
                .over(
                    partition_by=Analysis.repository_id,
                    order_by=(Analysis.created_at.desc(), Analysis.id.desc()),
                )
                .label("row_number"),
            )
            .filter(Analysis.repository_id.in_(repository_ids))
            .subquery()
        )
        for analysis in (
            db.query(Analysis)
            .join(ranked_analyses, ranked_analyses.c.analysis_id == Analysis.id)
            .filter(ranked_analyses.c.row_number == 1)
            .all()
        ):
            latest_analyses[analysis.repository_id] = analysis

    recent_runs = (
        db.query(AgentRun)
        .order_by(AgentRun.created_at.desc(), AgentRun.id.desc())
        .limit(5)
        .all()
    )
    return DashboardOverview(
        stats=dashboard_stats(db),
        repositories=[
            {
                "repository": RepositoryRead.model_validate(repository),
                "latest_analysis": (
                    AnalysisRead.model_validate(latest_analyses[repository.id])
                    if repository.id in latest_analyses
                    else None
                ),
            }
            for repository in repositories
        ],
        recent_agent_runs=[AgentRunRead.model_validate(run) for run in recent_runs],
    )


def _latest_analysis_workspace(db: Session, repository_id: uuid.UUID) -> tuple[Repository, Path] | None:
    repository = db.get(Repository, repository_id)
    if not repository:
        return None
    analysis = (
        db.query(Analysis)
        .filter(Analysis.repository_id == repository_id, Analysis.status == AnalysisStatus.COMPLETED)
        .order_by(Analysis.completed_at.desc())
        .first()
    )
    if analysis:
        return repository, analysis_workspace(repository_id, analysis.id)
    return repository, repository_workspace(repository_id)


@router.get("/repositories/{repository_id}/tree", tags=["repositories"])
def repository_tree(repository_id: uuid.UUID, db: Session = Depends(get_db)) -> list[dict]:
    result = _latest_analysis_workspace(db, repository_id)
    if not result:
        raise HTTPException(status_code=404, detail="Repository not found")
    _, workspace = result
    nodes: list[dict] = []
    skipped = {".git", "node_modules", "vendor", ".venv", "dist", "build"}
    count = 0
    for current, dirs, files in os.walk(workspace, followlinks=False):
        dirs[:] = [
            name for name in dirs
            if name not in skipped and not (Path(current) / name).is_symlink()
        ]
        for name in dirs + files:
            if count >= 5000:
                return nodes
            path = Path(current) / name
            if path.is_symlink():
                continue
            relative = path.relative_to(workspace).as_posix()
            try:
                if path.is_dir():
                    nodes.append({"path": relative, "type": "directory"})
                elif path.is_file():
                    nodes.append({"path": relative, "type": "file", "size_bytes": path.stat().st_size})
                count += 1
            except OSError:
                continue
    return nodes


@router.get(
    "/repositories/{repository_id}/file",
    response_model=FilePreview,
    tags=["repositories"],
)
def repository_file(
    repository_id: uuid.UUID,
    path: str = Query(..., min_length=1, max_length=2048),
    db: Session = Depends(get_db),
) -> FilePreview:
    result = _latest_analysis_workspace(db, repository_id)
    if not result:
        raise HTTPException(status_code=404, detail="Repository not found")
    _, workspace = result
    try:
        file_path = safe_file_path(workspace, path)
        content = file_path.read_text(encoding="utf-8", errors="replace")
    except (WorkspaceError, OSError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return FilePreview(path=path, content=content, size_bytes=file_path.stat().st_size)
