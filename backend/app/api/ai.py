import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db import get_db
from app.models import (
    AgentRun,
    AgentRunStatus,
    Analysis,
    AnalysisStatus,
    ChangeStatus,
    CodeChange,
    Finding,
    PullRequestDraft,
    Repository,
    TestArtifact,
)
from app.schemas import (
    AIConfigurationRead,
    AIConfigurationUpdate,
    AgentDescriptor,
    AgentRunCreate,
    AgentRunRead,
    AgentType,
    AnalysisRead,
    CodeChangeRead,
    Page,
    PullRequestApproval,
    PullRequestDraftCreate,
    PullRequestDraftRead,
    TestArtifactRead,
)
from app.services.agents import (
    AGENT_DESCRIPTORS,
    AGENT_OBJECTIVES,
    configured_providers,
    execute_agent_run,
    read_ai_configuration,
    save_ai_configuration,
)

router = APIRouter(prefix="/api/v1")


def _parse_cursor(cursor: str | None) -> int:
    if cursor is None:
        return 0
    try:
        offset = int(cursor)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid pagination cursor") from exc
    if offset < 0:
        raise HTTPException(status_code=400, detail="Invalid pagination cursor")
    return offset


@router.get("/ai/config", response_model=AIConfigurationRead, tags=["ai"])
def get_ai_configuration(db: Session = Depends(get_db)) -> AIConfigurationRead:
    provider, model = read_ai_configuration(db)
    return AIConfigurationRead(provider=provider, model=model, providers=configured_providers())


@router.put("/ai/config", response_model=AIConfigurationRead, tags=["ai"])
def update_ai_configuration(
    payload: AIConfigurationUpdate,
    db: Session = Depends(get_db),
) -> AIConfigurationRead:
    provider, model = save_ai_configuration(db, payload.provider, payload.model)
    return AIConfigurationRead(provider=provider, model=model, providers=configured_providers())


@router.get("/agents", response_model=list[AgentDescriptor], tags=["ai"])
def list_agent_descriptors() -> list[AgentDescriptor]:
    return [
        AgentDescriptor(id=agent_id, name=name, description=description)
        for agent_id, (name, description) in AGENT_DESCRIPTORS.items()
    ]


@router.get(
    "/repositories/{repository_id}/analyses",
    response_model=Page[AnalysisRead],
    tags=["analyses"],
)
def list_repository_analyses(
    repository_id: uuid.UUID,
    limit: int = Query(default=10, ge=1, le=100),
    cursor: str | None = None,
    db: Session = Depends(get_db),
) -> Page[AnalysisRead]:
    if db.get(Repository, repository_id) is None:
        raise HTTPException(status_code=404, detail="Repository not found")
    offset = _parse_cursor(cursor)
    rows = (
        db.query(Analysis)
        .filter(Analysis.repository_id == repository_id)
        .order_by(Analysis.created_at.desc(), Analysis.id.desc())
        .offset(offset)
        .limit(limit + 1)
        .all()
    )
    has_next = len(rows) > limit
    return Page(
        items=[AnalysisRead.model_validate(row) for row in rows[:limit]],
        next_cursor=str(offset + limit) if has_next else None,
    )


@router.get(
    "/analyses/{analysis_id}/tests",
    response_model=list[TestArtifactRead],
    tags=["tests"],
)
def list_test_artifacts(analysis_id: uuid.UUID, db: Session = Depends(get_db)) -> list[TestArtifactRead]:
    if db.get(Analysis, analysis_id) is None:
        raise HTTPException(status_code=404, detail="Analysis not found")
    rows = (
        db.query(TestArtifact)
        .filter(TestArtifact.analysis_id == analysis_id)
        .order_by(TestArtifact.created_at.asc())
        .all()
    )
    return [TestArtifactRead.model_validate(row) for row in rows]


@router.post(
    "/repositories/{repository_id}/agent-runs",
    response_model=AgentRunRead,
    status_code=status.HTTP_202_ACCEPTED,
    tags=["ai"],
)
def create_agent_run(
    repository_id: uuid.UUID,
    payload: AgentRunCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> AgentRunRead:
    repository = db.get(Repository, repository_id)
    if repository is None:
        raise HTTPException(status_code=404, detail="Repository not found")
    provider, model = read_ai_configuration(db)
    if not configured_providers()[provider]:
        raise HTTPException(
            status_code=503,
            detail=f"{provider.value.title()} credentials are not configured on the backend",
        )

    analysis_id = payload.analysis_id
    if analysis_id is None:
        latest = (
            db.query(Analysis)
            .filter(
                Analysis.repository_id == repository_id,
                Analysis.status == AnalysisStatus.COMPLETED,
            )
            .order_by(Analysis.completed_at.desc())
            .first()
        )
        analysis_id = latest.id if latest else None
    analysis = db.get(Analysis, analysis_id) if analysis_id else None
    if analysis is None or analysis.repository_id != repository_id:
        raise HTTPException(status_code=409, detail="Run a completed repository analysis before using agents")
    if analysis.status != AnalysisStatus.COMPLETED:
        raise HTTPException(status_code=409, detail="The selected analysis is not complete")

    finding = db.get(Finding, payload.finding_id) if payload.finding_id else None
    if payload.finding_id and finding is None:
        raise HTTPException(status_code=404, detail="Finding not found")
    if payload.agent_type == AgentType.CODE_FIXING:
        if finding is None or finding.analysis_id != analysis_id:
            raise HTTPException(
                status_code=422,
                detail="Code Fixing Agent requires a finding from the selected analysis",
            )
    elif finding and finding.analysis_id != analysis_id:
        raise HTTPException(status_code=422, detail="Finding does not belong to the selected analysis")

    prompt = (payload.prompt or "").strip() or AGENT_OBJECTIVES[payload.agent_type]
    run = AgentRun(
        id=uuid.uuid4(),
        repository_id=repository_id,
        analysis_id=analysis_id,
        finding_id=finding.id if finding else None,
        agent_type=payload.agent_type.value,
        status=AgentRunStatus.QUEUED,
        prompt=prompt,
        provider=provider.value,
        model=model,
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    background_tasks.add_task(
        execute_agent_run,
        run.id,
        payload.selected_paths,
        payload.token_budget or get_settings().ai_context_token_budget,
    )
    return AgentRunRead.model_validate(run)


@router.get(
    "/repositories/{repository_id}/agent-runs",
    response_model=Page[AgentRunRead],
    tags=["ai"],
)
def list_agent_runs(
    repository_id: uuid.UUID,
    limit: int = Query(default=25, ge=1, le=100),
    cursor: str | None = None,
    db: Session = Depends(get_db),
) -> Page[AgentRunRead]:
    if db.get(Repository, repository_id) is None:
        raise HTTPException(status_code=404, detail="Repository not found")
    offset = _parse_cursor(cursor)
    rows = (
        db.query(AgentRun)
        .filter(AgentRun.repository_id == repository_id)
        .order_by(AgentRun.created_at.desc(), AgentRun.id.desc())
        .offset(offset)
        .limit(limit + 1)
        .all()
    )
    has_next = len(rows) > limit
    return Page(
        items=[AgentRunRead.model_validate(row) for row in rows[:limit]],
        next_cursor=str(offset + limit) if has_next else None,
    )


@router.get("/agent-runs/{run_id}", response_model=AgentRunRead, tags=["ai"])
def get_agent_run(run_id: uuid.UUID, db: Session = Depends(get_db)) -> AgentRunRead:
    run = db.get(AgentRun, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Agent run not found")
    return AgentRunRead.model_validate(run)


@router.get(
    "/repositories/{repository_id}/changes",
    response_model=Page[CodeChangeRead],
    tags=["changes"],
)
def list_repository_changes(
    repository_id: uuid.UUID,
    limit: int = Query(default=25, ge=1, le=100),
    cursor: str | None = None,
    db: Session = Depends(get_db),
) -> Page[CodeChangeRead]:
    if db.get(Repository, repository_id) is None:
        raise HTTPException(status_code=404, detail="Repository not found")
    offset = _parse_cursor(cursor)
    rows = (
        db.query(CodeChange)
        .join(Finding, CodeChange.finding_id == Finding.id)
        .join(Analysis, Finding.analysis_id == Analysis.id)
        .filter(Analysis.repository_id == repository_id)
        .order_by(CodeChange.created_at.desc(), CodeChange.id.desc())
        .offset(offset)
        .limit(limit + 1)
        .all()
    )
    has_next = len(rows) > limit
    return Page(
        items=[CodeChangeRead.model_validate(row) for row in rows[:limit]],
        next_cursor=str(offset + limit) if has_next else None,
    )


@router.get(
    "/repositories/{repository_id}/pull-request-drafts",
    response_model=list[PullRequestDraftRead],
    tags=["pull requests"],
)
def list_pull_request_drafts(
    repository_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> list[PullRequestDraftRead]:
    if db.get(Repository, repository_id) is None:
        raise HTTPException(status_code=404, detail="Repository not found")
    rows = (
        db.query(PullRequestDraft)
        .join(CodeChange, PullRequestDraft.change_id == CodeChange.id)
        .join(Finding, CodeChange.finding_id == Finding.id)
        .join(Analysis, Finding.analysis_id == Analysis.id)
        .filter(Analysis.repository_id == repository_id)
        .order_by(PullRequestDraft.created_at.desc())
        .all()
    )
    return [PullRequestDraftRead.model_validate(row) for row in rows]


@router.post(
    "/changes/{change_id}/pull-request-drafts",
    response_model=PullRequestDraftRead,
    status_code=status.HTTP_201_CREATED,
    tags=["pull requests"],
)
def create_pull_request_draft(
    change_id: uuid.UUID,
    payload: PullRequestDraftCreate,
    db: Session = Depends(get_db),
) -> PullRequestDraftRead:
    change = db.get(CodeChange, change_id)
    if change is None:
        raise HTTPException(status_code=404, detail="Code change not found")
    if change.status != ChangeStatus.ACCEPTED:
        raise HTTPException(status_code=409, detail="Accept the proposed code change before preparing a PR draft")
    draft = PullRequestDraft(
        id=uuid.uuid4(),
        change_id=change.id,
        title=payload.title,
        body=payload.body,
        base_branch=payload.base_branch,
        status="prepared",
    )
    db.add(draft)
    db.commit()
    db.refresh(draft)
    return PullRequestDraftRead.model_validate(draft)


@router.post(
    "/pull-request-drafts/{draft_id}/approve",
    response_model=PullRequestDraftRead,
    tags=["pull requests"],
)
def approve_pull_request_draft(
    draft_id: uuid.UUID,
    payload: PullRequestApproval,
    db: Session = Depends(get_db),
) -> PullRequestDraftRead:
    draft = db.get(PullRequestDraft, draft_id)
    if draft is None:
        raise HTTPException(status_code=404, detail="Pull request draft not found")
    if draft.status != "prepared":
        raise HTTPException(status_code=409, detail="Only prepared drafts can be approved")
    draft.status = "approved_locally"
    draft.approved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(draft)
    return PullRequestDraftRead.model_validate(draft)
