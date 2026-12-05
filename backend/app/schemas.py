from datetime import datetime
from enum import StrEnum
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
