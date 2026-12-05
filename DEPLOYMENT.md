# Deployment and Operations

## Supported local development

The supported verification target is Windows PowerShell with Python 3.12+, Node.js 20.19+ (or 22.12+/24), npm, and Git. Local backend persistence defaults to SQLite at `backend/devpilot.db`. Keep the API and frontend on loopback.

```powershell
Copy-Item .env.example .env
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -e "backend[dev]"
Set-Location frontend
npm ci
Set-Location ..
.\start-dev.ps1
```

The frontend is `http://127.0.0.1:5173/`; the API is `http://127.0.0.1:8000/`. Stop the exact processes started by the script with `.\stop-dev.ps1`. Process IDs and stdout/stderr logs are kept in `%LOCALAPPDATA%\DevPilot-AI`; the script validates recorded command lines before stopping a PID.

To run checks:

```powershell
Set-Location backend
python -m pytest
Set-Location ..\frontend
npm run build
npm run lint
npm audit --audit-level=high
```

Use an isolated temporary database/workspace for tests: the backend integration tests clear their configured tables.

## Environment and secrets

Copy `.env.example` to `.env`; do not commit `.env`. Local development uses SQLite unless `DATABASE_URL` is explicitly supplied. `WORKSPACE_ROOT=workspaces` is relative to the backend working directory. Vite loads root `.env` values only when prefixed with `VITE_`; never put provider/GitHub credentials in a `VITE_` variable.

Live provider keys are optional for development. Configure `OPENAI_API_KEY` or `GEMINI_API_KEY` on the backend host only. Optional GitHub access uses `GITHUB_TOKEN`; scope it to only the repositories and actions required. No credentials are embedded in CI.

## Docker Compose preparation (not verified)

`compose.yaml` defines PostgreSQL, the API, and static frontend. Host ports are mapped to `127.0.0.1`; Compose constructs a PostgreSQL/psycopg connection URL from `POSTGRES_PASSWORD`. Use URL-safe characters for that password. The API image binds to its container interface; never publish its port beyond loopback. The frontend image applies browser security headers.

Docker is unavailable in the current environment. The Compose build, container networking/loopback middleware behavior, PostgreSQL connection, health checks, and persistence have not been tested. PostgreSQL schema creation currently uses SQLAlchemy metadata; there are no Alembic migrations. Do not interpret the Compose configuration as a verified production deployment.

## CI

`.github/workflows/ci.yml` runs Python tests and `pip-audit`, plus frontend lint/build and `npm audit`. These workflows have been added but have not run on GitHub in this task.

## Production release blockers

Do not deploy publicly until all items below are addressed and verified:

1. Authentication, repository ownership/authorization, audit events, and tenant-scoped queries.
2. Alembic migrations, PostgreSQL integration tests, backup/restore, and data retention.
3. Durable background workers with isolated resource/network/filesystem limits and bounded clone storage.
4. TLS, secure secret management/rotation, reviewed CORS/CSRF behavior, production logging/monitoring, and production-grade rate limits.
5. Explicitly approved and audited external GitHub operations; generated proposals remain non-executable by default.
6. CI execution, container/network verification, dependency/security review, and a production threat-model review.
