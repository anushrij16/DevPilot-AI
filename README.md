# DevPilot AI

Autonomous software engineering agent foundation for analyzing GitHub repositories, surfacing bugs and security issues, proposing fixes, generating tests, and automating documentation.

## Phase 1 status

The workspace is initialized with a React + Vite + TypeScript + Tailwind frontend, a FastAPI backend with health and repository-analysis contracts, SQLite persistence fallback, Docker Compose configuration, and project architecture/agent/task documentation.

## Phase 3 status

The backend now supports GitHub repository registration, metadata lookup, isolated Git workspaces, file trees and previews, Python AST checks, Bandit security findings, asynchronous analysis lifecycle, findings pagination, dashboard statistics, and proposed (unapplied) code-change review. Analysis never executes repository code or installs repository dependencies.

Local development uses SQLAlchemy 2.0.37 with the pure-Python `pysqlite` driver and SQLite. PostgreSQL URLs are retained as a future configuration option but native async PostgreSQL drivers are not used on this Windows host.

## Project root

Use this directory (`DevPilot-AI`) as the sole application root. The workspace already contained an empty nested `DevPilot-AI/` directory with its own empty `.git`; it was preserved because existing files must not be deleted without approval and is excluded from the outer repository. Do not add application files there.

## Requirements

- Node.js 20.19+ (or 22.12+) and npm
- Python 3.12+
- Docker Desktop with Docker Compose (optional for the full containerized stack)

## Local development

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

The Vite server is available at `http://localhost:5173`. Its API base defaults to `http://localhost:8000/api/v1`; override with `VITE_API_BASE_URL` if needed.

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[dev]"
python -m uvicorn app.main:app --reload
```

The health endpoint is `http://localhost:8000/api/v1/health`; OpenAPI docs are at `http://localhost:8000/docs`. The health route does not require PostgreSQL.

### Docker Compose

Copy `.env.example` to `.env`, replace `POSTGRES_PASSWORD` with a local secret, then run from the project root:

```powershell
docker compose up --build
```

The app is served at `http://localhost:8080`, the API at `http://localhost:8000`, and the database is internal to the Compose network. Do not commit `.env`. Provider keys are optional until their integrations are implemented.

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md): system boundaries, API contracts, initial data model, and trust boundaries.
- [AGENTS.md](AGENTS.md): implementation and parallel work conventions.
- [TASKS.md](TASKS.md): completed Phase 1 work and independent follow-on agent work streams.
