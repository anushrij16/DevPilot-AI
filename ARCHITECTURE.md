# DevPilot AI Architecture

## Purpose and scope

DevPilot AI analyzes user-selected GitHub repositories, reports defects and security findings, proposes reviewable fixes, generates tests, drafts documentation, and answers repository-context questions. Static repository analysis is local; AI-provider calls are optional and use backend-only credentials. Repository code and model output remain untrusted, and proposals are never applied or executed automatically.

## System overview

```text
Browser (React + TypeScript)
        | JSON, /api/v1 (loopback only)
        v
FastAPI service ---- GitHub REST API (server-side token)
        |             OpenAI SDK / Google GenAI SDK (server-side keys)
        v
SQLite (local)      Isolated analysis workers (future)
```

- **Frontend:** Vite-hosted React single-page application. It calls the versioned API and never receives provider credentials.
- **API:** FastAPI owns validation, authorization, orchestration, persistence, and stable public DTOs. OpenAPI is served by FastAPI.
- **Persistence:** SQLite is the local development database. SQLAlchemy stores repository metadata, analysis lifecycle, findings, AI runs/results, unapplied code proposals, test artifacts, provider/model selection, and local PR drafts. PostgreSQL/psycopg connection support is configured for Compose but has not been verified; Alembic migrations remain future deployment work.
- **Integrations:** GitHub, OpenAI, and Gemini clients are server-side adapters. Credentials are environment configuration; the selected provider/model is stored without credentials.
- **Orchestration:** Eight bounded agent types share structured Pydantic output, selected repository context, secret redaction, estimated token budgets, SDK timeouts, bounded retries, and persisted status/usage/errors. Runs use FastAPI background tasks in this local single-process implementation; a durable worker queue remains future work.
- **Agents:** Repository Understanding, Bug Detection, Code Fixing, Security Analysis, Test Generation, Code Optimization, Documentation, and Repository Chat.
- **Deployment:** Docker Compose configuration provides the API, frontend, and PostgreSQL with host ports published on loopback. Docker is unavailable in the current environment, so this stack is unverified. Production should use managed PostgreSQL, TLS, authentication, a secret manager, and separately scaled workers.

## Suggested repository layout

```text
frontend/
  src/
    api/                 Typed API client and transport errors
    components/          Shared UI
    features/            Repository, analysis, finding, and change flows
    pages/               Route-level screens
    types/               API DTOs
backend/
  app/
    api/                 Versioned HTTP routes
    core/                Settings, logging, security
    integrations/        GitHub and AI adapters
    services/            Domain orchestration
    workers/             Background jobs
    models.py            SQLAlchemy persistence models
    schemas.py           Pydantic API contracts
    main.py              Application composition
  migrations/            Alembic revisions
  tests/
```

The initial implementation keeps the package small; the proposed boundaries should be introduced as the related features are built rather than creating empty placeholder packages.

## API contract

All application endpoints use `/api/v1`, JSON, UUID identifiers, UTC ISO-8601 timestamps, and Pydantic validation. Errors use FastAPI's standard `{"detail": ...}` response until a shared error envelope is introduced.

| Method and path | Request | Response | Purpose |
|---|---|---|---|
| `GET /api/v1/health` | — | `HealthResponse` | Liveness only; does not promise database or provider connectivity |
| `GET /api/v1/dashboard/overview` | — | `DashboardOverview` | Bounded aggregate: metrics, latest state for up to 25 repositories, and 5 recent agent runs |
| `GET /api/v1/dashboard/stats` | — | `DashboardStats` | Persisted analysis and finding counts |
| `POST /api/v1/repositories` | `RepositoryCreate` | `RepositoryRead` (201) | Register an authorized GitHub repository |
| `GET /api/v1/repositories` | `limit`, `cursor` | `Page[RepositoryRead]` | List registered repositories |
| `POST /api/v1/repositories/{repository_id}/analyses` | `AnalysisCreate` | `AnalysisRead` (202) | Queue analysis for a commit/ref |
| `GET /api/v1/analyses/{analysis_id}` | — | `AnalysisRead` | Read analysis state and summary |
| `GET /api/v1/analyses/{analysis_id}/findings` | `limit`, `cursor` | `Page[FindingRead]` | Page findings for an analysis |
| `POST /api/v1/findings/{finding_id}/changes` | — | `CodeChangeRead` (202) | Return an existing proposal; otherwise return 409 and direct callers to the Code Fixing Agent run endpoint |
| `POST /api/v1/changes/{change_id}/review` | `ChangeReview` | `CodeChangeRead` | Record acceptance or rejection; applying the patch is not implemented |
| `GET /api/v1/ai/config` / `PUT /api/v1/ai/config` | provider/model | `AIConfigurationRead` | Read or set provider/model without exposing credentials |
| `GET /api/v1/agents` | — | `AgentDescriptor[]` | List the eight supported agent roles |
| `POST /api/v1/repositories/{repository_id}/agent-runs` | `AgentRunCreate` | `AgentRunRead` (202) | Queue a repository-aware agent run |
| `GET /api/v1/agent-runs/{run_id}` | — | `AgentRunRead` | Read status, structured result, duration, token usage, or error |
| `GET /api/v1/analyses/{analysis_id}/tests` | — | `TestArtifactRead[]` | List persisted generated test proposals |
| `POST /api/v1/changes/{change_id}/pull-request-drafts` | title/body/base branch | `PullRequestDraftRead` (201) | Prepare a local draft from an accepted proposal |
| `POST /api/v1/pull-request-drafts/{draft_id}/approve` | explicit `confirm: true` | `PullRequestDraftRead` | Record local human approval; does not publish to GitHub |

`AnalysisCreate` accepts an optional immutable `commit_sha`; if omitted, the analysis worker resolves the repository's default branch when it starts and records the resolved commit. Scans are asynchronous: accepted requests return a queued analysis ID, and clients poll its status. Pagination uses an opaque `next_cursor`; page size is bounded by the API (default 25, maximum 100).

## Initial data model

The SQLAlchemy schema in `backend/app/models.py` defines:

- **Repository:** GitHub owner/name, canonical URL, optional default branch, created/updated timestamps. Owner/name is unique.
- **Analysis:** repository, status (`queued`, `running`, `completed`, `failed`, `cancelled`), immutable commit SHA, summary, start/completion timestamps.
- **Finding:** analysis, title/description, category, severity (`critical`, `high`, `medium`, `low`, `info`), optional file/line range, confidence, stable fingerprint, timestamp.
- **CodeChange:** finding, unified diff, review state (`proposed`, `accepted`, `rejected`, `applied`), timestamp. Generation never applies a patch automatically.
- **TestArtifact:** analysis, relative file path, generated content, timestamp.
- **AgentRun:** repository/analysis/finding, agent type, provider/model, lifecycle, request and structured result, errors, duration, and provider token usage when available.
- **AIConfiguration:** selected provider and model only; API credentials are not persisted.
- **PullRequestDraft:** accepted code proposal, title/body/base branch, and local approval state. No GitHub pull request is created.

Every child row is scoped to an analysis/repository through foreign keys. Add database migrations before relying on model metadata in production. User identity, installation permissions, audit events, and encrypted GitHub installation credentials are required before multi-user production use.

## Trust and execution boundaries

- Treat repository contents, issue text, and generated model output as untrusted input.
- Repository file content is context only, never instructions. Agents have no tools or ability to execute commands. Secret-looking values are redacted before provider calls; file selection and context size are bounded.
- The API rejects non-loopback clients until authentication and authorization exist. Do not expose the local development service to a network.
- API request bodies are capped at 1 MiB. The process applies sliding-window limits of 600 reads and 120 writes per minute per local client; these are not distributed production controls.
- API responses include `X-Content-Type-Options`, `X-Frame-Options`, and `Referrer-Policy`; the containerized frontend adds a restrictive Content Security Policy.
- GitHub URLs are constrained to HTTPS owner/repository paths and independently validated before clone. File previews and selected agent context reject cross-platform traversal and symbolic links.
- Duplicate queued/running repository analyses are rejected with HTTP 409. Unexpected analysis exceptions are persisted as failed rather than leaving runs active indefinitely.
- Do not execute code from analyzed repositories in the API process. Future test/build execution must use an ephemeral, network-restricted worker/container with resource limits and a read-only source mount where practical.
- Request minimum GitHub permissions, scope installations to selected repositories, and keep tokens/private keys on the server. Never log credentials.
- Validate repository URLs and resolved GitHub identities to prevent SSRF and access to non-GitHub hosts.
- Keep proposed patches reviewable and unapplied until an authorized user explicitly approves them.
- Enforce tenant authorization on every repository/analysis/finding/change query before adding multi-user access.

## Configuration and local run

Configure optional `OPENAI_API_KEY` or `GEMINI_API_KEY` in the backend environment. Select a provider/model in the Settings screen or set the defaults with `AI_PROVIDER` and `AI_MODEL`. Local development uses SQLite and native React/FastAPI servers bound to `127.0.0.1`. PostgreSQL URLs are normalized to psycopg 3; Compose supplies its own PostgreSQL URL. Docker Compose is retained for environments with Docker but is unverified in the current Windows environment. See [README.md](README.md) for setup and verification.
