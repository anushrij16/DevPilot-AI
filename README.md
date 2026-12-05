# DevPilot AI

DevPilot AI is a local, single-user assistant for reviewing GitHub repositories. It performs bounded static analysis, explains findings, proposes human-reviewable changes, generates test/documentation proposals, and answers repository-context questions.

## Problem

Understanding unfamiliar code, finding common defects, and preparing safe changes takes time. General-purpose AI can also overstate what it inspected, expose secrets, or make changes without adequate review.

## Proposed solution

DevPilot combines local static scanning with optional server-side AI providers. Repository files and prompts are untrusted context, AI output is validated and persisted as a proposal, and the application never runs repository code, applies patches, or publishes a pull request.

## Key features

- Eleven React screens: Overview, Repositories, Repository Explorer, Bug Detector, Security Scanner, Code Fixer, Testing, AI Agents, Documentation, Pull Requests, and Settings.
- GitHub repository registration and commit-pinned analysis workspaces.
- Python AST checks and Bandit security scanning; bounded read-only source browsing.
- Eight agents: repository understanding, bug detection, code fixing, security analysis, test generation, code optimization, documentation, and repository chat.
- Optional OpenAI/Gemini provider selection, backend-only credentials, bounded context, secret redaction, request timeouts, retries, and persisted run/token metadata.
- Reviewable diffs, generated tests/docs, and local-only pull-request drafts.
- Dashboard statistics backed by persisted analysis/finding data.
- SQLite local persistence; PostgreSQL connection support is configured for Compose but has not been verified in this environment.

## Typical workflow

1. Register a GitHub repository and pin an analysis to a commit.
2. Clone the selected commit into an isolated local workspace.
3. Review static AST/Bandit findings and browse source files.
4. Optionally select an AI agent and bounded repository context.
5. Review proposed fixes, tests, and documentation; nothing is applied or executed automatically.
6. Accept or reject a proposal and prepare a local pull-request draft if needed. Publishing is not implemented.

## Technology stack

| Area | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Python 3.12+, FastAPI, Pydantic, SQLAlchemy |
| Static analysis | Python AST, Bandit |
| Persistence | SQLite for local development; PostgreSQL/psycopg configuration for Compose |
| AI integrations | OpenAI and Google Gemini SDKs |
| Quality/operations | pytest, ESLint, TypeScript build, GitHub Actions, PowerShell |

## Project structure

```text
.
├── backend/
│   ├── app/                 # FastAPI routes, domain services, and integrations
│   └── tests/
├── frontend/
│   └── src/                 # React application and typed API client
├── .github/workflows/      # CI checks
├── ARCHITECTURE.md
├── API_DOCUMENTATION.md
├── SECURITY.md
├── TEST_REPORT.md
├── compose.yaml
├── start-dev.ps1
└── stop-dev.ps1
```

## System architecture

The browser calls versioned `/api/v1` FastAPI routes. The API validates repository URLs and inputs, stores metadata and analysis results through SQLAlchemy, clones GitHub sources into isolated analysis workspaces, and runs Python AST/Bandit static analysis. Optional provider calls originate only from the backend. The local API rejects non-loopback clients, applies request-size/rate limits, and does not provide multi-user identity or authorization.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the routes, DTOs, data model, and trust boundaries. The interactive OpenAPI page is at `http://127.0.0.1:8000/docs` while the backend is running.

```mermaid
flowchart LR
    Browser[React frontend] -->|/api/v1| API[FastAPI on loopback]
    API --> DB[(SQLite)]
    API --> GitHub[GitHub REST API]
    API --> Workspace[Commit-pinned workspace]
    Workspace --> Static[AST and Bandit scans]
    API --> Providers[Optional OpenAI or Gemini]
    Static --> Results[Persisted findings]
    Providers --> Proposals[Review-only proposals]
```

## AI agent architecture

Eight bounded agent roles share structured Pydantic output validation, repository-specific context selection, path and context-size limits, common secret-pattern redaction, provider timeouts, bounded retries, and persisted execution status, duration, and token usage where returned by the provider. Repository contents and user instructions are labelled untrusted; the agents have no tools and are not permitted to execute code or change repositories. A provider call is live only when its backend credential is configured; tests use mocked providers.

## Installation and local run (Windows PowerShell)

Requirements: Windows 11, Python 3.12+, Node.js 20.19+ or 22.12+/24, npm, and Git on `PATH`.

```powershell
Copy-Item .env.example .env
# Optionally edit .env locally. Never paste provider keys into chat or commit .env.
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -e "backend[dev]"
Set-Location frontend
npm ci
Set-Location ..
.\start-dev.ps1
```

The startup script runs both services on loopback only and checks that they respond. It writes process state and logs under `%LOCALAPPDATA%\DevPilot-AI`. Stop only those recorded services with:

```powershell
.\stop-dev.ps1
```

Manual development commands:

```powershell
# Terminal 1
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# Terminal 2
Set-Location frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

## Environment configuration

Copy `.env.example` to `.env` at the project root. Local API development defaults to SQLite at `backend/devpilot.db`; `WORKSPACE_ROOT=workspaces` is relative to the backend working directory. Vite reads only `VITE_`-prefixed values from the root environment file.

For live AI, set `OPENAI_API_KEY` or `GEMINI_API_KEY` in the root `.env` file on the backend host, then choose the provider/model in Settings. Credentials are not sent to or returned by the frontend and must never be supplied in chat. The latest local verification attempted a minimal Gemini request, which failed; see [TEST_REPORT.md](TEST_REPORT.md) for the measured result.

`GITHUB_TOKEN` is optional and is used only by the backend GitHub REST integration. Use the minimum repository permissions required and keep it in the ignored `.env` file. No real credentials are included in `.env.example`.

## Screenshots

No screenshots were available in the repository at the time Phase 5 verification was performed.

## Testing results

See [TEST_REPORT.md](TEST_REPORT.md) for the exact commands, results, warnings, and unverified checks. Automated tests use a temporary SQLite database and mocked AI/GitHub responses where applicable. A minimal live Gemini request was attempted but did not succeed; no successful live AI call, remote repository clone, Docker deployment, or PostgreSQL migration test is claimed.

## Security considerations

- Keep the API bound to `127.0.0.1`; authentication, multi-user repository ownership, and production authorization are not implemented.
- Request bodies are capped at 1 MiB; API calls use process-local sliding-window limits. The limits are development guardrails, not a distributed/production abuse-control system.
- Repository URLs are HTTPS GitHub owner/repository URLs only. File browsing and AI-generated file paths reject traversal and symbolic links.
- Repository source is untrusted. Static analysis does not execute it, generated tests are not run, generated patches are never applied, and pull-request drafts are never published.
- Provider keys remain backend-only and common secret formats are redacted before AI context is sent. Redaction is a best-effort defense, not a guarantee against novel secret formats.
- Do not expose this unauthenticated application to a LAN or public network.

See [SECURITY.md](SECURITY.md) for the threat model and release blockers.

## Known limitations

- No application login, multi-user identity, tenant isolation, or repository ownership enforcement.
- No Alembic migrations; PostgreSQL connectivity and schema migration are not verified.
- In-process FastAPI background tasks are not durable and are not suitable for production-scale workloads.
- AI output, test artifacts, and pull-request drafts are local proposals only; no code execution, patch application, or remote PR publishing exists.
- A minimal Gemini live request was attempted but failed; successful live AI behavior remains unverified.
- Docker is unavailable in this environment. The two public repositories supplied for live checks were empty, so no repository registration or clone was completed.

## Future scope

Add authentication and repository authorization, Alembic migrations and verified PostgreSQL support, durable isolated workers, audited human-approved patch application, remote PR integration with explicit consent, broader language analyzers, retention/backup controls, and production observability before any public deployment.

## Deployment preparation

See [DEPLOYMENT.md](DEPLOYMENT.md). GitHub Actions checks and Docker Compose configuration are present, but Docker and PostgreSQL have not been run here. The application is not production-ready.

## User and API documentation

- [USER_GUIDE.md](USER_GUIDE.md)
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md)
- [TASKS.md](TASKS.md)
