# DevPilot AI

DevPilot AI is a local single-user development tool for analyzing GitHub repositories, explaining bugs and security findings, proposing fixes, generating tests and documentation, and chatting with repository context.

## Implemented phases

The React + Vite + TypeScript frontend and FastAPI backend support repository registration and static analysis (Python AST and Bandit), findings, read-only source browsing, a configurable OpenAI/Gemini provider layer, eight repository-aware agents, structured and persisted AI results, proposed code changes, test artifacts, and local pull-request drafts.

Repository code is treated as untrusted input. Static scans do not execute repository code. AI-generated code/tests are never executed or applied. A code-change approval records a review decision only; preparing or approving a pull-request draft does not publish to GitHub. Authentication is not implemented, so the API rejects non-loopback clients and must not be exposed to a network.

Local development uses SQLAlchemy 2.0.37, SQLite, and the Python OpenAI and Google GenAI SDKs. PostgreSQL and isolated worker execution remain future work; Docker is optional and is unavailable in the current development environment.

## Project root

Use this directory (`DevPilot-AI`) as the sole application root. The workspace already contained an empty nested `DevPilot-AI/` directory with its own empty `.git`; it was preserved because existing files must not be deleted without approval and is excluded from the outer repository. Do not add application files there.

## Requirements

- Node.js 20.19+ (or 22.12+) and npm
- Python 3.12+
- Provider credentials for live AI calls (optional for local development and tests)
- Docker Desktop with Docker Compose (optional for the full containerized stack)

## Local development

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

The Vite server is available at `http://localhost:5173` or `http://127.0.0.1:5173`. The API base defaults to port `8000` on the same host; override with `VITE_API_BASE_URL` if needed.

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[dev]"
python -m uvicorn app.main:app --reload
```

The health endpoint is `http://localhost:8000/api/v1/health`; OpenAPI docs are at `http://localhost:8000/docs`. The health route does not require PostgreSQL.

### AI providers

Copy `.env.example` to `.env` if using environment-file configuration. Configure `OPENAI_API_KEY` or `GEMINI_API_KEY` on the backend only. Optionally set `AI_PROVIDER`, `AI_MODEL`, and the timeout, retry, and context-budget variables. The Settings screen can select a provider and model; that selection is persisted in SQLite, while credentials remain environment-only and are never returned to the frontend.

AI runs require a completed repository analysis. Choose repository files explicitly in Repository Explorer or allow automatic context selection. Context is bounded by an estimated token budget and common credentials are redacted before provider transmission. Provider usage and duration are stored when returned by the SDK. No live provider call is claimed or tested without valid credentials.

The Repository Chat screen uses the same context and safety rules as other agents. Generated Pytest artifacts are proposals and are not run. PR functionality prepares and locally approves draft metadata only; remote GitHub pull-request creation is not implemented.

### Verification

Run frontend checks from `frontend/`:

```powershell
npm run build
npm run lint
```

Run backend tests from `backend/`:

```powershell
python -m pytest
```

The backend tests use mocked provider responses and do not require provider credentials. In a shared development database, point `DATABASE_URL` and `WORKSPACE_ROOT` at temporary test paths before running tests because the existing API test fixture clears its database tables.

### Docker Compose

Copy `.env.example` to `.env`, replace `POSTGRES_PASSWORD` with a local secret, then run from the project root:

```powershell
docker compose up --build
```

The app is served at `http://localhost:8080`, the API at `http://localhost:8000`, and the database is internal to the Compose network. Do not commit `.env`. Provider keys are optional until their integrations are implemented.

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md): system boundaries, API contracts, initial data model, and trust boundaries.
- [AGENTS.md](AGENTS.md): implementation and parallel work conventions.
- [TASKS.md](TASKS.md): implementation status, verification, and remaining blockers.
