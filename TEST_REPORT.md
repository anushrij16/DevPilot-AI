# Phase 5 Test Report

## Verification environment

- Windows 11 / PowerShell workspace; backend tests used Python 3.12.10 and pytest 9.2.0 with an isolated temporary SQLite database.
- No project-root or backend `.env` file was present. No provider credentials were found through the application configuration endpoint.
- Docker was unavailable. No controlled GitHub repository was supplied, and no external registration/clone was attempted.
- Existing local application processes responded at the configured loopback URLs. One local record was confirmed against the test fixtures and removed as misleading sample data; unrelated workspace directories were left untouched.

## Results

| Area | Result |
|---|---|
| Backend tests | `python -m pytest`: **33 passed**, 0 failed, 4 dependency/framework deprecation warnings. |
| Frontend production build | `npm run build`: **passed** (TypeScript and Vite production build). |
| Frontend lint | `npm run lint`: **passed**. |
| Frontend dependency audit | `npm audit --audit-level=high`: **0 vulnerabilities**. |
| Backend dependency audit | `pip-audit --skip-editable`: **no known vulnerabilities** among audited installed distributions; the local editable project distribution was skipped. |
| Browser screens | All 11 screens rendered with their expected heading. Screen search navigated to the selected screen. |
| Responsive check | At a 390px viewport, document body width was 390px; no horizontal overflow was observed. |
| API connectivity | `GET /api/v1/health` returned HTTP 200. Dashboard and repository analysis data loaded in the UI. |
| Dashboard consistency | A persisted record initially matched the exact `acme/storefront`/`unsafe.py` test fixtures in the backend tests. It was removed as misleading local test data. After cleanup, the API reports 0 repositories, 0 analyses, and 0 findings; the dashboard now shows its empty state. |
| SQLite persistence | A backend test verified records remained available after disposing/reconnecting the SQLite engine. A separate live backend process restart was not performed. |
| Git hygiene / scripts | `git diff --check` and PowerShell parser checks for both startup/shutdown scripts passed. |

The backend suite emitted four deprecation warnings from installed FastAPI/Starlette/OpenTelemetry components and the existing FastAPI startup-event hook; they did not fail tests.

## AI and repository integration

- AI adapter, eight-agent, approval/rejection, generation, and provider error cases were exercised with mocked providers. These are **not live AI tests**.
- OpenAI/Gemini live calls, real credential rejection/rate-limit behavior, token accounting against provider responses, and provider timeouts were **not verified live** because credentials were not configured.
- The persisted test-fixture repository's file tree and read-only source preview were inspected before cleanup; no source code was executed. The record was deleted through its repository API endpoint and only its remaining empty workspace directory was removed. Unrelated workspace directories were left untouched. A new controlled GitHub repository registration and remote clone were **not attempted**.
- AST and Bandit behavior were exercised by backend tests against local fixtures. Repository code was not executed.

## Deployment and security limitations

- Docker/Compose and PostgreSQL connectivity/migration behavior were **not tested**; Docker was unavailable and Alembic migrations are not implemented.
- GitHub Actions workflow files were added but no hosted workflow run was observed.
- The application remains a local single-user development tool. Authentication, repository ownership authorization, durable isolated workers, and production-grade operational controls remain release blockers.
- The local API binds to loopback and applies request/body limits; these safeguards do not replace authentication or production network controls.
- Existing persisted local repository data was not deleted or rewritten. Its provenance was not established as part of this verification.
