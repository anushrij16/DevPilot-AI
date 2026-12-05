# Project Tasks

## Phase 1 — Foundation (completed)

- [x] Inspect workspace, Git roots, and installed toolchains.
- [x] Select the current workspace as the single project root; preserve and exclude the pre-existing empty nested Git root rather than deleting it.
- [x] Scaffold React, Vite, TypeScript, and Tailwind CSS in `frontend/`.
- [x] Initialize FastAPI, runtime configuration, a versioned liveness route, and initial Pydantic/SQLAlchemy contracts in `backend/`.
- [x] Define architecture, API contracts, data entities, trust boundaries, contribution conventions, and local setup documentation.
- [x] Add Docker Compose services for PostgreSQL, API, and frontend plus a non-secret environment template.
- [x] Add focused backend health/contract tests and verify the frontend production build and backend tests.
- [ ] Re-run Oxlint when Windows Application Control permits its native binding; `npm run lint` is currently blocked by host policy.
- [ ] Run Docker Compose verification on a machine with Docker Desktop; Docker is not installed in this environment.
- [ ] Verify SQLAlchemy model imports/migrations where Windows Application Control permits the installed SQLAlchemy native extension.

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

## Parallel implementation streams

These are separate bounded work streams for frontend, backend, AI integration, and testing agents. They may start in parallel using the stable contract in `ARCHITECTURE.md`; coordinate contract changes rather than duplicating DTO definitions.

### Frontend agent — repository and analysis experience

- [x] Build the responsive dark-theme dashboard, collapsible/mobile navigation, and all 11 requested workspace screens.
- [x] Preserve the live `/api/v1/health` integration and add typed client functions/DTOs for the documented repository, analysis, finding, and review routes.
- [x] Clearly label all unimplemented analysis data and local-only controls as illustrative demo content; do not imply repository scans, test execution, or GitHub actions occurred.
- [x] Add loading/error feedback for the API health state, responsive layouts, and accessible navigation/control labels.
- [ ] Connect repository, analysis, findings, code-change, test, agent, documentation, and pull request views when their backend APIs are implemented.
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

- Implement server-side GitHub and OpenAI adapters with environment-driven configuration, timeouts, retries, rate-limit handling, and sanitized structured logs.
- Define bounded prompts/output schemas for findings, proposed patches, tests, and documentation; treat all repository/model content as untrusted.
- Persist AI proposals as unapplied `CodeChange`/`TestArtifact` records; do not run repository code in the API or apply a patch automatically.
- **Acceptance:** adapter contract tests cover success, invalid model output, provider errors, and missing configuration without requiring live secrets.

### Testing agent — quality and security guardrails

- [x] Add contract tests for API request/response shapes and URL validation.
- [x] Add integration tests for repository registration, analysis lifecycle, findings, and change review.
- [x] Add malicious path and AST analysis fixtures.
- [ ] Add PostgreSQL migration and authorization boundary tests.
- [ ] Establish CI checks for type/build/lint, migration checks, and dependency/security scanning.
- **Acceptance:** checks run without real provider credentials, report failures explicitly, and include regression cases for the documented trust boundaries.

## Release readiness (after parallel streams)

- [ ] Add isolated, resource-limited worker execution for repository analysis and test runs.
- [ ] Add audit events, retention policy, encrypted integration secrets, rate limits, and production observability.
- [ ] Deploy with managed PostgreSQL, TLS, secret management, and documented backup/restore procedures.
