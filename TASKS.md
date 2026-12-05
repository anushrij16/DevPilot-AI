# Project Tasks

## Phase 5 — Hardening and verification (implemented; environment-limited)

- [x] Add loopback request enforcement, API body-size/rate limits, response security headers, stricter GitHub URL/path validation, and duplicate-analysis protection.
- [x] Improve analysis failure persistence, dashboard aggregation, Bandit scan exclusions, and local AI-context safety.
- [x] Add explicit loading/empty states for repository analysis and finding screens; remove the persisted test-fixture repository from the local database and verify the clean dashboard.
- [x] Add GitHub Actions CI, loopback-only Compose port mappings, non-root backend container setup, and Windows PowerShell start/stop scripts.
- [x] Update the project, security, deployment, user, API, and test documentation.
- [x] Verify all 11 frontend screens, screen search, API connectivity, and a 390px mobile viewport in the browser.
- [x] Run the backend suite (33 passed), frontend production build, ESLint, npm audit, and pip-audit; details are recorded in [TEST_REPORT.md](TEST_REPORT.md).
- [ ] Resolve the live Gemini integration check: a fresh backend configuration sees a non-empty key, but the serving API reports Gemini unavailable; an attempted safe restart could not bind because port 8000 remained occupied by a process that is no longer visible for safe termination. One minimal `gemini-2.5-flash` request failed with a sanitized provider error; see [TEST_REPORT.md](TEST_REPORT.md).
- [ ] Register and clone a user-approved controlled GitHub repository; both supplied public repositories were empty (0 KB; contents endpoints returned 404), so a non-empty repository is required.
- [ ] Run static bug/security scans and verify repository agents, proposals, generated artifacts, dashboards, and review workflows after a non-empty repository is supplied. Eight-agent usage was explicitly approved but remains blocked until Gemini is available through the serving API.
- [ ] Verify Docker Compose and PostgreSQL on a machine with Docker Desktop/PostgreSQL available.
- [ ] Resolve production blockers: authentication/authorization, migrations, durable isolated workers, and production-grade operational controls.

## Phase 1 — Foundation (completed)

- [x] Inspect workspace, Git roots, and installed toolchains.
- [x] Select the current workspace as the single project root; preserve and exclude the pre-existing empty nested Git root rather than deleting it.
- [x] Scaffold React, Vite, TypeScript, and Tailwind CSS in `frontend/`.
- [x] Initialize FastAPI, runtime configuration, a versioned liveness route, and initial Pydantic/SQLAlchemy contracts in `backend/`.
- [x] Define architecture, API contracts, data entities, trust boundaries, contribution conventions, and local setup documentation.
- [x] Add Docker Compose services for PostgreSQL, API, and frontend plus a non-secret environment template.
- [x] Add focused backend health/contract tests and verify the frontend production build and backend tests.
- [x] Run the configured frontend ESLint command successfully on Windows; optional Oxlint was not configured or run.
- [ ] Run Docker Compose verification on a machine with Docker Desktop; Docker is not installed in this environment.
- [x] Verify SQLAlchemy model imports through the complete SQLite test suite on Python 3.12.

## Phase 3 — Backend development (completed)

- [x] Add repository registration, detail, listing, delete, and GitHub REST metadata integration.
- [x] Add secure HTTPS-only GitHub clone handling and analysis-isolated workspaces.
- [x] Add repository file trees and bounded source previews with traversal and symlink defenses.
- [x] Add Python AST bug analysis, Bandit security scanning, and severity classification.
- [x] Add queued/running/completed/failed analysis lifecycle and finding persistence.
- [x] Add finding pagination, code-change proposals/review, and actual dashboard statistics.
- [x] Add SQLite fallback persistence using SQLAlchemy 2.0.37 pure-Python-compatible operation.
- [x] Add unit and integration coverage for API contracts, lifecycle, findings, AST, and path security.
- [ ] Complete Alembic migrations and PostgreSQL migration verification.
- [ ] Add authentication/authorization and multi-user repository ownership enforcement.
- [ ] Add isolated resource-limited worker infrastructure and test/build execution.

## Phase 4 — Agentic AI integration (implemented and verified)

- [x] Add backend-only OpenAI and Gemini SDK providers with environment-driven keys, selectable models, timeout handling, bounded retries, structured JSON validation, and actionable errors.
- [x] Add the eight specialized agents: repository understanding, bug detection, code fixing, security analysis, test generation, code optimization, documentation, and repository chat.
- [x] Persist provider/model selection, agent-run lifecycle, structured output, proposed changes, test artifacts, token usage, durations, and errors in SQLite.
- [x] Add repository context selection, conservative token-budget truncation, secret redaction, and static AST/Bandit findings in agent context.
- [x] Treat repository content as untrusted data; restrict requests to loopback; never execute generated code, apply changes, or publish pull requests automatically.
- [x] Connect repository, analysis, explorer, findings, fix review, generated tests/docs, agent chat, provider settings, and local PR-draft flows to backend APIs; remove illustrative mock results from implemented screens.
- [x] Add explicit local human approval for code proposals and PR drafts; remote PR publishing remains unavailable.
- [x] Update `.env.example`, `README.md`, and `ARCHITECTURE.md` with provider setup and safety boundaries.
- [x] Add mocked-provider tests for structured findings, context redaction, test artifact persistence, proposal review, local PR approval, missing credentials, and loopback restriction.
- [x] Run frontend production build, ESLint, and backend tests in an isolated verification environment (13 backend tests passed).
- [x] Confirm no live-provider requests were attempted because no provider credentials are configured.
- [ ] Verify live provider calls after valid credentials are intentionally configured; no live integration is claimed in this environment.
- [ ] Add Alembic migrations, authentication/authorization, durable isolated workers, and actual GitHub PR publishing before production use.

## Parallel implementation streams

These are separate bounded work streams for frontend, backend, AI integration, and testing agents. They may start in parallel using the stable contract in `ARCHITECTURE.md`; coordinate contract changes rather than duplicating DTO definitions.

### Frontend agent — repository and analysis experience

- [x] Build the responsive dark-theme dashboard, collapsible/mobile navigation, and all 11 requested workspace screens.
- [x] Preserve the live `/api/v1/health` integration and add typed client functions/DTOs for the documented repository, analysis, finding, and review routes.
- [x] Clearly label all unimplemented analysis data and local-only controls as illustrative demo content; do not imply repository scans, test execution, or GitHub actions occurred.
- [x] Add loading/error feedback for the API health state, responsive layouts, and accessible navigation/control labels.
- [x] Connect repository, analysis, findings, code-change, test, agent, documentation, provider settings, and local pull-request draft views to backend APIs.
- **Acceptance:** frontend production build succeeds; navigation and responsive behavior are verified; demo content is never presented as live analysis.

### Backend agent — API, authorization, and persistence

- [x] Implement repository registration/listing/detail/delete, GitHub metadata lookup, and analysis lifecycle endpoints.
- [x] Implement finding pagination, change review, dashboard statistics, file trees, and source previews.
- [x] Implement SQLite persistence with SQLAlchemy pure-Python operation and isolate workspaces under the configured root.
- [x] Implement AST analysis, severity classification, and Bandit security scanning.
- [ ] Add Alembic migrations from the initial SQLAlchemy schema and repository-level service boundaries.
- [ ] Add authentication/authorization before exposing repository data to multiple users; validate ownership at every query.
- **Acceptance:** OpenAPI matches the shared contract, migrations apply cleanly to PostgreSQL, and endpoint/service tests cover validation, authorization, pagination, and lifecycle transitions.

### AI integration agent — safe analysis and generation adapters

- [x] Implement server-side OpenAI and Gemini adapters with environment-driven configuration, timeouts, retries, and sanitized error logs.
- [x] Define bounded prompts/output schemas for findings, proposed patches, tests, and documentation; treat all repository/model content as untrusted.
- [x] Persist AI proposals as unapplied `CodeChange`/`TestArtifact` records; do not run repository code in the API or apply a patch automatically.
- **Acceptance:** adapter contract tests cover success, invalid model output, provider errors, and missing configuration without requiring live secrets.

### Testing agent — quality and security guardrails

- [x] Add contract tests for API request/response shapes and URL validation.
- [x] Add integration tests for repository registration, analysis lifecycle, findings, and change review.
- [x] Add malicious path and AST analysis fixtures.
- [x] Add mocked AI provider, secret redaction, structured output, proposal review, and local approval coverage.
- [ ] Add PostgreSQL migration and authorization boundary tests.
- [x] Add GitHub Actions checks for backend tests/dependency audit and frontend lint/build/dependency audit; remote workflow execution remains unverified.
- **Acceptance:** checks run without real provider credentials, report failures explicitly, and include regression cases for the documented trust boundaries.

## Release readiness (after parallel streams)

- [ ] Add isolated, resource-limited worker execution for repository analysis and test runs.
- [ ] Add audit events, retention policy, encrypted integration secrets, rate limits, and production observability.
- [ ] Deploy with managed PostgreSQL, TLS, secret management, and documented backup/restore procedures.
