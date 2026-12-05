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

## Live application verification follow-up (2026-12-05)

This follow-up records a separate live check and supersedes earlier environment-sensitive observations above.

| Check | Actual result |
|---|---|
| Root `.env` Git hygiene | File is present and `git check-ignore` confirms it is ignored. No credential value was printed. |
| Gemini configuration | A fresh backend Python configuration check found a non-empty Gemini key. The currently serving API reports `providers.gemini=false`; its process did not load the current environment. |
| Backend restart | Restart was attempted only after confirming the original loopback Uvicorn process. The replacement could not bind because port 8000 remained occupied; the current listener's process is no longer visible to this session for safe termination. The existing API remains responsive. |
| Frontend/backend connection | Frontend returned HTTP 200 on `127.0.0.1:5173`; the browser rendered live dashboard values from the API on `127.0.0.1:8000`. Both are loopback-bound. |
| API and agent catalog | Health returned `ok`; the API returned all 8 agent descriptors. |
| Live dashboard | API/browser showed 1 pre-existing repository, 1 queued analysis, 0 completed/failed analyses, and 0 findings (including 0 bugs and 0 security findings). The queued record was not modified or analyzed because its authorization/provenance is unknown. |
| Gemini model/live request | A single minimal request was sent using `gemini-2.5-flash`; it failed with a sanitized provider `ClientError`. No response, token metrics, or model availability is claimed. |
| Target repository scan and workflows | Two authorized public URLs were checked: `anushrij16/DevPilot-AI` and `anushrij16/DevPilot2-AI`. Both reported 0 KB and HTTP 404 from the root contents endpoint; neither was registered or cloned and no static scan was run. The user approved eight live agent runs (512-token context each, backend retries may reach 24 provider attempts total), but no run was launched because no source-bearing repository is available and the serving API reports Gemini unavailable. No repository code was executed, no generated changes were applied, and no pull request was published. |

### Remaining live-verification blockers

- Safely restart the existing backend process so the serving API loads the root `.env`; do not terminate a process that cannot be positively identified.
- Recheck Gemini configuration and model availability, then retry the minimal live request only after the backend reload issue is resolved.
- Obtain a non-empty authorized small GitHub repository before registration, cloning, static bug detection, or security scanning; both supplied repositories were empty.
- Resolve Gemini availability in the serving backend before using the recorded approval for the eight agent runs. Repository chat, proposals, generated tests/documentation, and live approval/rejection workflows remain unverified.
- Existing persisted local repository data was not deleted or rewritten. Its provenance was not established as part of this verification.
