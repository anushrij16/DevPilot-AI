# API Documentation

The backend exposes a versioned JSON API under `/api/v1`. UUIDs identify persisted resources, and API errors normally use FastAPI's `{"detail": ...}` response. Interactive OpenAPI is available at `/docs` while the local backend is running.

## Access and limits

- Only loopback clients are accepted until authentication and authorization exist. Do not expose the API to a network.
- Request bodies are limited to 1 MiB.
- In-process limits are 600 read and 120 write requests per minute per client.
- CORS origins come from backend `CORS_ORIGINS`.
- API keys are never accepted in API payloads.

## System and dashboard

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Liveness only; no database/provider readiness guarantee |
| `GET` | `/dashboard/stats` | Persisted repository, analysis, and finding counts |
| `GET` | `/dashboard/overview` | Aggregated counts, latest analysis for up to 25 repositories, and 5 recent agent runs |

## Repositories and analyses

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/repositories` | Register HTTPS GitHub `owner/repository`; returns `RepositoryRead` (201) |
| `GET` | `/repositories?limit=&cursor=` | Paged repository listing |
| `GET` | `/repositories/{repository_id}` | Get registered metadata |
| `DELETE` | `/repositories/{repository_id}` | Delete repository metadata/workspace (204) |
| `POST` | `/repositories/{repository_id}/analyses` | Queue an analysis; returns `AnalysisRead` (202); rejects duplicate active scans with 409 |
| `GET` | `/repositories/{repository_id}/analyses` | Paged analysis history |
| `GET` | `/analyses/{analysis_id}` | Get lifecycle status and summary |
| `GET` | `/analyses/{analysis_id}/findings?limit=&cursor=` | Paged persisted findings |
| `GET` | `/repositories/{repository_id}/tree` | Bounded read-only file tree |
| `GET` | `/repositories/{repository_id}/file?path=` | Bounded source preview; traversal/symlinks rejected |

`AnalysisCreate` accepts an optional 7–40 character hexadecimal commit SHA. Without one, the analysis worker resolves the repository default branch when it begins. Lifecycle values are `queued`, `running`, `completed`, `failed`, and `cancelled`. A queued response does not imply the scan completed successfully.

## Changes, tests, and pull-request drafts

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/findings/{finding_id}/changes` | Return an existing proposal or 409 with Code Fixing Agent guidance |
| `GET` | `/repositories/{repository_id}/changes` | Page code proposals |
| `POST` | `/changes/{change_id}/review` | Set `accepted` or `rejected`; does not apply a patch |
| `GET` | `/analyses/{analysis_id}/tests` | List generated test proposals; none are run |
| `GET` | `/repositories/{repository_id}/pull-request-drafts` | List local draft metadata |
| `POST` | `/changes/{change_id}/pull-request-drafts` | Prepare a draft from an accepted code proposal (201) |
| `POST` | `/pull-request-drafts/{draft_id}/approve` | Require `{"confirm": true}` and record local approval only |

No route publishes a GitHub pull request or applies a repository patch.

## AI configuration and agent runs

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/ai/config` | Read selected provider/model and configured-provider booleans; never returns keys |
| `PUT` | `/ai/config` | Save provider/model selection only |
| `GET` | `/agents` | List the eight supported agent roles |
| `POST` | `/repositories/{repository_id}/agent-runs` | Queue a run for a completed analysis |
| `GET` | `/repositories/{repository_id}/agent-runs` | Page repository agent-run history |
| `GET` | `/agent-runs/{run_id}` | Read run status, result/error, duration, and usage |

Agent types: `repository_understanding`, `bug_detection`, `code_fixing`, `security_analysis`, `test_generation`, `code_optimization`, `documentation`, `repository_chat`. `AgentRunCreate` supports an optional prompt, completed `analysis_id`, finding ID, up to 100 selected paths, and an estimated token budget of 512–16,000. Repository chat requires a non-empty prompt; code fixing requires a finding from the selected analysis.

Run status values are `queued`, `running`, `completed`, and `failed`. Provider calls require backend environment credentials. Token counts are provider-reported when available; mocked tests do not represent live provider verification.

## Pagination and stable DTOs

Page responses use `{"items": [...], "next_cursor": "..."}`. Page sizes are bounded (maximum 100). DTO definitions and status enums are in `backend/app/schemas.py`; database entities are in `backend/app/models.py`. `ARCHITECTURE.md` records the shared contracts and trust boundaries.
