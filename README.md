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
├── docs/
│   └── screenshots/        # Sanitized live localhost UI captures
├── compose.yaml
├── start-dev.ps1
└── stop-dev.ps1
```

## System architecture

The browser calls versioned `/api/v1` FastAPI routes. The API validates repository URLs and inputs, stores metadata and analysis results through SQLAlchemy, clones GitHub sources into isolated analysis workspaces, and runs Python AST/Bandit static analysis. Optional provider calls originate only from the backend. The local API rejects non-loopback clients, applies request-size/rate limits, and does not provide multi-user identity or authorization.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the routes, DTOs, data model, and trust boundaries. The interactive OpenAPI page is at `http://127.0.0.1:8001/docs` with the default local configuration.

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

The startup script defaults to the verified loopback configuration: frontend `127.0.0.1:5173`, backend `127.0.0.1:8001`, and API base URL `http://127.0.0.1:8001/api/v1`. It verifies backend identity, agent routes and CORS, plus the Vite app and its configured API URL, before reusing a service already running on either port. An unrelated or unhealthy listener is reported and never stopped. Process state and logs are stored under `%LOCALAPPDATA%\DevPilot-AI`.

Stop only services started by the script with:

```powershell
.\stop-dev.ps1
```

Healthy DevPilot services that were already running are reused and are left running by the stop script; the stop script only stops verified processes that the startup script started. For a non-default configuration, set the API and frontend ports before both commands. The API base URL is derived from the API port; if you set `VITE_API_BASE_URL` yourself, it must match that port:

Starting or stopping services does not change repository data or the persisted AI provider/model selection.

```powershell
$env:DEVPILOT_API_PORT = '8002'
$env:DEVPILOT_FRONTEND_PORT = '5173'
.\start-dev.ps1
# Later, in this session:
.\stop-dev.ps1
```

Manual development commands:

```powershell
# Terminal 1
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001

# Terminal 2
Set-Location frontend
$env:VITE_API_BASE_URL = 'http://127.0.0.1:8001/api/v1'
npm run dev -- --host 127.0.0.1 --port 5173
```

## Environment configuration

Copy `.env.example` to `.env` at the project root. Local API development defaults to SQLite at `backend/devpilot.db`; `WORKSPACE_ROOT=workspaces` is relative to the backend working directory. Vite reads only `VITE_`-prefixed values from the root environment file.

For live AI, set `OPENAI_API_KEY` or `GEMINI_API_KEY` in the root `.env` file on the backend host, then choose the provider/model in Settings. Credentials are not sent to or returned by the frontend and must never be supplied in chat. An earlier smoke check completed a minimal Gemini request through a fresh loopback backend (**30 prompt / 30 completion tokens**); the later approved Code Fixing run and its measured usage are recorded below. The existing port-8000 listener still reports Gemini unavailable and could not be safely identified for restart; see [TEST_REPORT.md](TEST_REPORT.md).

`GITHUB_TOKEN` is optional and is used only by the backend GitHub REST integration. Use the minimum repository permissions required and keep it in the ignored `.env` file. No real credentials are included in `.env.example`.

## Screenshots

These sanitized captures show the running localhost application and actual repository analysis data. The unrelated local repository row in the dashboard image is redacted. Finding screens currently show the first API page only; the dashboard cards are aggregate totals.

### Dashboard

![DevPilot AI dashboard with live aggregate statistics](docs/screenshots/dashboard.png)

### Repository explorer

![Repository explorer showing the authorized repository tree](docs/screenshots/repository-explorer.png)

### Bug detector

![Bug detector showing persisted static-analysis findings](docs/screenshots/bug-detector.png)

### Security scanner

![Security scanner showing persisted Bandit findings](docs/screenshots/security-scanner.png)

### AI agents

![AI agents screen showing the eight available agent roles](docs/screenshots/ai-agents.png)

### Code Fixer

![Code Fixer screen in the main application](docs/screenshots/code-fixer.png)

The approved live Code Fixing proposal was generated and displayed in an isolated temporary application and database; it was not imported into the main application's records or applied to source. Its measured result is documented in [TEST_REPORT.md](TEST_REPORT.md).

## Testing results

See [TEST_REPORT.md](TEST_REPORT.md) for exact commands, results, warnings, and unverified checks. The final backend suite passed (**46 tests, 4 dependency/framework deprecation warnings**) using a unique temporary SQLite database established before application imports, with a FastAPI database dependency override and a fail-closed database-path guard. Consistent snapshots before and after the suite were byte-identical; tests did not alter live records or provider settings. The frontend production build and ESLint passed. The frontend on `127.0.0.1:5173` and backend on `127.0.0.1:8001` are healthy; Gemini / `gemini-2.5-flash` is selected and configured. The authorized repository was freshly scanned at commit `0fc851297d2b9fbf343728b7b988f8d2fb631d8f`, yielding 209 AST/Bandit findings; the dashboard reports 2 repositories, 2 analyses, and 209 findings. One approved Gemini Code Fixing run on a controlled fixture generated a reviewable diff; it passed `git apply --check` and was not applied. The isolated run used 740 prompt and 275 completion tokens.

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
- The original port-8000 backend reports Gemini unavailable and its listener cannot currently be identified through the available process-inspection interface. The temporary frontend configuration uses a separate latest-code backend on loopback port 8001; see [TEST_REPORT.md](TEST_REPORT.md).
- Bug Detector and Security Scanner currently request only the first 100 findings from the cursor-paginated API. For analyses with more than 100 findings, these screens show partial per-category lists while dashboard cards retain aggregate totals; UI pagination remains to be implemented.
- An earlier test fixture deleted records from the shared live SQLite database. The fixture is now isolated and guarded, but the available backups were created after that incident. Backup-only carving recovered 411 schema-valid finding rows into a separate forensic database; no repository or analysis rows were recovered, and 12 of the 423 prior findings remain unaccounted for. Nothing has been merged into the live database; restoring or merging carved rows still requires approval.
- Static analysis of the authorized repository reported 101 AST assertion warnings and 108 Bandit findings, mostly low-confidence heuristic results; no high-severity finding or clearly actionable production bug was identified. A controlled `eval` fixture verifies deterministic diff generation and mocked review workflows without executing the fixture or applying patches. The approved live run produced a proposal visible in the isolated Code Fixer UI; its diff was validated without applying it. Mocked tests cover separate approval and rejection decisions; no live review decision was made.
- Docker is unavailable in this environment; Docker Compose and PostgreSQL migration behavior remain unverified.

## Future scope

Add authentication and repository authorization, Alembic migrations and verified PostgreSQL support, durable isolated workers, audited human-approved patch application, remote PR integration with explicit consent, broader language analyzers, retention/backup controls, and production observability before any public deployment.

## Deployment preparation

See [DEPLOYMENT.md](DEPLOYMENT.md). GitHub Actions checks and Docker Compose configuration are present, but Docker and PostgreSQL have not been run here. The application is not production-ready.

## User and API documentation

- [USER_GUIDE.md](USER_GUIDE.md)
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md)
- [TASKS.md](TASKS.md)
