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

- Implement repository registration/listing, analysis lifecycle, finding pagination, and change-review endpoints.
- Add Alembic migrations from the initial SQLAlchemy schema and repository-level service boundaries.
- Add authentication/authorization before exposing repository data to multiple users; validate GitHub URLs and enforce ownership at every query.
- **Acceptance:** OpenAPI matches the shared contract, migrations apply cleanly to PostgreSQL, and endpoint/service tests cover validation, authorization, pagination, and lifecycle transitions.

### AI integration agent — safe analysis and generation adapters

- Implement server-side GitHub and OpenAI adapters with environment-driven configuration, timeouts, retries, rate-limit handling, and sanitized structured logs.
- Define bounded prompts/output schemas for findings, proposed patches, tests, and documentation; treat all repository/model content as untrusted.
- Persist AI proposals as unapplied `CodeChange`/`TestArtifact` records; do not run repository code in the API or apply a patch automatically.
- **Acceptance:** adapter contract tests cover success, invalid model output, provider errors, and missing configuration without requiring live secrets.

### Testing agent — quality and security guardrails

- Add contract tests for API request/response shapes, persistence/migration tests against PostgreSQL, and frontend API/UI tests.
- Add test fixtures for authorization boundaries, malicious repository content, URL/SSRF validation, and generated patch review/approval.
- Establish CI checks for type/build/lint, Python tests, migration checks, and dependency/security scanning.
- **Acceptance:** checks run without real provider credentials, report failures explicitly, and include regression cases for the documented trust boundaries.

## Release readiness (after parallel streams)

- [ ] Add isolated, resource-limited worker execution for repository analysis and test runs.
- [ ] Add audit events, retention policy, encrypted integration secrets, rate limits, and production observability.
- [ ] Deploy with managed PostgreSQL, TLS, secret management, and documented backup/restore procedures.
