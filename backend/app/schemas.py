from datetime import datetime
from enum import StrEnum
import json
import re
from typing import Generic, TypeVar
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator


class HealthResponse(BaseModel):
    status: str
    service: str


class AnalysisStatus(StrEnum):
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class Severity(StrEnum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFO = "info"


class ChangeStatus(StrEnum):
    PROPOSED = "proposed"
    ACCEPTED = "accepted"
    REJECTED = "rejected"
    APPLIED = "applied"


class ReviewDecision(StrEnum):
    ACCEPTED = "accepted"
    REJECTED = "rejected"


class AIProviderName(StrEnum):
    OPENAI = "openai"
    GEMINI = "gemini"


class AgentType(StrEnum):
    REPOSITORY_UNDERSTANDING = "repository_understanding"
    BUG_DETECTION = "bug_detection"
    CODE_FIXING = "code_fixing"
    SECURITY_ANALYSIS = "security_analysis"
    TEST_GENERATION = "test_generation"
    CODE_OPTIMIZATION = "code_optimization"
    DOCUMENTATION = "documentation"
    REPOSITORY_CHAT = "repository_chat"


class AgentRunStatus(StrEnum):
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


class APIModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class RepositoryCreate(APIModel):
    github_url: HttpUrl

    @field_validator("github_url")
    @classmethod
    def validate_github_repository_url(cls, value: HttpUrl) -> HttpUrl:
        path_parts = value.path.strip("/").split("/")
        if (
            value.scheme != "https"
            or value.host != "github.com"
            or value.port != 443
            or value.username is not None
            or value.password is not None
            or value.query is not None
            or value.fragment is not None
            or len(path_parts) != 2
            or not all(path_parts)
            or not re.fullmatch(r"[A-Za-z0-9-]{1,39}", path_parts[0])
            or not re.fullmatch(r"[A-Za-z0-9_.-]{1,100}", path_parts[1].removesuffix(".git"))
        ):
            raise ValueError("Provide an HTTPS URL for a GitHub owner/repository")
        return value


class RepositoryRead(APIModel):
    id: UUID
    full_name: str
    github_url: HttpUrl
    default_branch: str | None
    created_at: datetime


class AnalysisCreate(APIModel):
    commit_sha: str | None = Field(
        default=None, min_length=7, max_length=40, pattern=r"^[0-9a-fA-F]+$"
    )


class AnalysisRead(APIModel):
    id: UUID
    repository_id: UUID
    status: AnalysisStatus
    commit_sha: str | None
    summary: str | None
    started_at: datetime | None
    completed_at: datetime | None


class FindingRead(APIModel):
    id: UUID
    analysis_id: UUID
    title: str
    description: str
    category: str
    severity: Severity
    file_path: str | None
    line_start: int | None
    line_end: int | None
    confidence: float | None
    fingerprint: str


class CodeChangeRead(APIModel):
    id: UUID
    finding_id: UUID
    patch: str
    status: ChangeStatus
    created_at: datetime


class ChangeReview(BaseModel):
    decision: ReviewDecision


class AIFinding(BaseModel):
    title: str = Field(min_length=1, max_length=500)
    description: str = Field(min_length=1, max_length=12000)
    category: str = Field(pattern=r"^(bug|security|optimization|documentation)$")
    severity: Severity
    file_path: str | None = None
    line_start: int | None = Field(default=None, ge=1)
    line_end: int | None = Field(default=None, ge=1)
    confidence: float = Field(ge=0, le=1)


class GeneratedTest(BaseModel):
    file_path: str = Field(min_length=1, max_length=2048)
    content: str = Field(min_length=1, max_length=100000)


class CodeEdit(BaseModel):
    file_path: str = Field(min_length=1, max_length=2048)
    line_start: int = Field(ge=1)
    line_end: int = Field(ge=1)
    old_text: str = Field(min_length=1, max_length=20000)
    new_text: str = Field(max_length=20000)


class AIOutput(BaseModel):
    summary: str = Field(min_length=1, max_length=12000)
    findings: list[AIFinding] = Field(default_factory=list, max_length=50)
    unified_diff: str | None = Field(default=None, max_length=100000)
    code_edits: list[CodeEdit] = Field(default_factory=list, max_length=1)
    no_fix_needed: bool = False
    tests: list[GeneratedTest] = Field(default_factory=list, max_length=25)
    documentation: str | None = Field(default=None, max_length=200000)
    recommendations: list[str] = Field(default_factory=list, max_length=50)
    answer: str | None = None


class AIConfigurationUpdate(BaseModel):
    provider: AIProviderName
    model: str = Field(min_length=1, max_length=128, pattern=r"^[A-Za-z0-9._:/-]+$")


class AIConfigurationRead(BaseModel):
    provider: AIProviderName
    model: str
    providers: dict[AIProviderName, bool]


class AgentDescriptor(BaseModel):
    id: AgentType
    name: str
    description: str


class AgentRunCreate(BaseModel):
    agent_type: AgentType
    prompt: str | None = Field(default=None, max_length=12000)
    analysis_id: UUID | None = None
    finding_id: UUID | None = None
    selected_paths: list[str] = Field(default_factory=list, max_length=100)
    token_budget: int | None = Field(default=None, ge=512, le=16000)

    @field_validator("prompt")
    @classmethod
    def require_chat_prompt(cls, value: str | None, info) -> str | None:
        if info.data.get("agent_type") == AgentType.REPOSITORY_CHAT and not (value and value.strip()):
            raise ValueError("Repository chat requires a non-empty prompt")
        return value


class AgentRunRead(APIModel):
    id: UUID
    repository_id: UUID
    analysis_id: UUID | None
    finding_id: UUID | None
    code_change_id: UUID | None
    agent_type: AgentType
    status: AgentRunStatus
    prompt: str
    result: AIOutput | None
    error: str | None
    provider: AIProviderName
    model: str
    duration_ms: int | None
    prompt_tokens: int | None
    completion_tokens: int | None
    created_at: datetime
    started_at: datetime | None
    completed_at: datetime | None

    @field_validator("result", mode="before")
    @classmethod
    def parse_result_json(cls, value: str | dict | None) -> dict | None:
        if isinstance(value, str):
            return json.loads(value)
        return value


class PullRequestDraftCreate(BaseModel):
    title: str = Field(min_length=1, max_length=256)
    body: str = Field(min_length=1, max_length=20000)
    base_branch: str = Field(min_length=1, max_length=255)


class PullRequestApproval(BaseModel):
    confirm: bool

    @field_validator("confirm")
    @classmethod
    def require_explicit_confirmation(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Explicit human approval is required")
        return value


class PullRequestDraftRead(APIModel):
    id: UUID
    change_id: UUID
    title: str
    body: str
    base_branch: str
    status: str
    created_at: datetime
    approved_at: datetime | None


class TestArtifactRead(APIModel):
    id: UUID
    analysis_id: UUID
    file_path: str
    content: str
    created_at: datetime


T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    items: list[T]
    next_cursor: str | None = None


class FilePreview(APIModel):
    path: str
    content: str
    size_bytes: int


class FileTreeNode(APIModel):
    path: str
    type: str
    size_bytes: int | None = None
    children: list["FileTreeNode"] = Field(default_factory=list)


class DashboardStats(APIModel):
    repositories: int
    analyses: int
    completed_analyses: int
    failed_analyses: int
    findings: int
    bugs: int
    security_findings: int
    critical_findings: int
    high_findings: int


class DashboardRepository(BaseModel):
    repository: RepositoryRead
    latest_analysis: AnalysisRead | None = None


class DashboardOverview(BaseModel):
    stats: DashboardStats
    repositories: list[DashboardRepository]
    recent_agent_runs: list[AgentRunRead]
