# DevPilot AI Architecture

## Purpose and scope

DevPilot AI analyzes user-authorized GitHub repositories, reports defects and security findings, proposes reviewable fixes, generates tests, and drafts documentation. Phase 1 establishes the project boundaries and contracts; it does not yet clone or execute repository code, call external AI/GitHub services, or apply changes.

## System overview

```text
Browser (React + TypeScript + Tailwind)
        | HTTPS / JSON, /api/v1
        v
FastAPI service ---- GitHub REST API (least-privilege app/token)
        |             OpenAI API (server-side key)
        v
PostgreSQL          Isolated analysis workers (future)
```

- **Frontend:** Vite-hosted React single-page application. It calls the versioned API and never receives provider credentials.
- **API:** FastAPI owns validation, authorization, orchestration, persistence, and stable public DTOs. OpenAPI is served by FastAPI.
- **Persistence:** PostgreSQL stores repository metadata, analysis lifecycle, normalized findings, proposed changes, and generated test artifacts. SQLAlchemy models define the initial schema; Alembic migrations will own deployed schema evolution.
- **Integrations:** GitHub and OpenAI clients are server-side adapters. Their credentials and model selection are environment configuration, not source constants.
- **Workers:** Long-running scans, AI calls, and test generation should run in a separately scalable worker process, coordinated through a durable queue. The initial scaffold deliberately does not introduce a broker before workload requirements are established.
- **Deployment:** Docker Compose provides the API, frontend, and PostgreSQL for local development. Production should use managed PostgreSQL, TLS, a secret manager, and separately scaled workers.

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
| `POST /api/v1/repositories` | `RepositoryCreate` | `RepositoryRead` (201) | Register an authorized GitHub repository |
| `GET /api/v1/repositories` | `limit`, `cursor` | `Page[RepositoryRead]` | List registered repositories |
| `POST /api/v1/repositories/{repository_id}/analyses` | `AnalysisCreate` | `AnalysisRead` (202) | Queue analysis for a commit/ref |
| `GET /api/v1/analyses/{analysis_id}` | — | `AnalysisRead` | Read analysis state and summary |
| `GET /api/v1/analyses/{analysis_id}/findings` | `limit`, `cursor` | `Page[FindingRead]` | Page findings for an analysis |
| `POST /api/v1/findings/{finding_id}/changes` | — | `CodeChangeRead` (202) | Request a proposed, unapplied fix |
| `POST /api/v1/changes/{change_id}/review` | `ChangeReview` | `CodeChangeRead` | Accept or reject a proposal; applying it requires explicit user confirmation |

`AnalysisCreate` accepts an optional immutable `commit_sha`; if omitted, the API resolves the repository's default branch at queue time and records the resolved commit. Scans are asynchronous: accepted requests return a queued analysis ID, and clients poll its status. Pagination uses an opaque `next_cursor`; page size is bounded by the API (default 25, maximum 100).

## Initial data model

The SQLAlchemy schema in `backend/app/models.py` defines:

- **Repository:** GitHub owner/name, canonical URL, optional default branch, created/updated timestamps. Owner/name is unique.
- **Analysis:** repository, status (`queued`, `running`, `completed`, `failed`, `cancelled`), immutable commit SHA, summary, start/completion timestamps.
- **Finding:** analysis, title/description, category, severity (`critical`, `high`, `medium`, `low`, `info`), optional file/line range, confidence, stable fingerprint, timestamp.
- **CodeChange:** finding, unified diff, review state (`proposed`, `accepted`, `rejected`, `applied`), timestamp. Generation never applies a patch automatically.
- **TestArtifact:** analysis, relative file path, generated content, timestamp.

Every child row is scoped to an analysis/repository through foreign keys. Add database migrations before relying on model metadata in production. User identity, installation permissions, audit events, and encrypted GitHub installation credentials are required before multi-user production use.

## Trust and execution boundaries

- Treat repository contents, issue text, and generated model output as untrusted input.
- Do not execute code from analyzed repositories in the API process. Future test/build execution must use an ephemeral, network-restricted worker/container with resource limits and a read-only source mount where practical.
- Request minimum GitHub permissions, scope installations to selected repositories, and keep tokens/private keys on the server. Never log credentials.
- Validate repository URLs and resolved GitHub identities to prevent SSRF and access to non-GitHub hosts.
- Keep proposed patches reviewable and unapplied until an authorized user explicitly approves them.
- Enforce tenant authorization on every repository/analysis/finding/change query before adding multi-user access.

## Configuration and local run

Copy `.env.example` to `.env`, replace the local database password, then use `docker compose up --build`. The frontend is served at `http://localhost:8080`, the API at `http://localhost:8000`, and interactive API docs at `http://localhost:8000/docs`. See [README.md](README.md) for native development commands.
