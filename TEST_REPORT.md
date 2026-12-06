# Phase 5 Test Report

> Historical baseline: the initial verification block below records an earlier 33-test run and environment state. The resumed and final sections later in this report supersede those counts and configuration observations.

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

### Initial live-verification blockers (historical; see resumed verification below)

- Safely restart the existing backend process so the serving API loads the root `.env`; do not terminate a process that cannot be positively identified.
- Recheck Gemini configuration and model availability, then retry the minimal live request only after the backend reload issue is resolved.
- Obtain a non-empty authorized small GitHub repository before registration, cloning, static bug detection, or security scanning; both supplied repositories were empty.
- Resolve Gemini availability in the serving backend before using the recorded approval for the eight agent runs. Repository chat, proposals, generated tests/documentation, and live approval/rejection workflows remain unverified.
- Existing persisted local repository data was not deleted or rewritten. Its provenance was not established as part of this verification.

## Resumed live AI verification

This continuation supersedes the earlier blockers where the underlying state changed. The original API on port 8000 was not terminated or restarted because its listener process could not be safely identified. A separate verification API was run on `127.0.0.1:8001`, then stopped; the original frontend and backend remain running on loopback.

### Provider and repository

- Confirmed the project-root `.env` is ignored by Git and that Gemini is configured, without displaying the credential.
- Fresh backend settings and the temporary API reported Gemini configured. Model metadata lookup succeeded for `gemini-2.5-flash`.
- After removing the provider-incompatible Gemini response schema, a minimal live request succeeded with **30 prompt and 30 completion tokens**. Gemini JSON is now validated locally, and generation output is capped at 512 tokens.
- Verified GitHub source files, registered and cloned the user-authorized repository, and analyzed pinned commit `0fc851297d2b9fbf343728b7b988f8d2fb631d8f`.
- The clone exposed 81 tree entries / 47 source files. A bounded source preview succeeded; a traversal request was rejected with HTTP 400. AI-context selection found 52 candidates and no excluded-path violations.
- AST/Bandit analysis completed without executing repository code: **209 static findings (101 bugs, 108 security; all low severity)**.

### Live agents

All eight agent types were submitted once with a 512-token repository-context budget and Gemini output capped at 512 tokens. Seven runs completed; repository understanding failed after the configured retry policy with invalid structured output.

| Agent | Result | Recorded prompt / completion tokens |
|---|---|---:|
| Repository understanding | Failed structured-output validation after retries; no usage metrics recorded. | unavailable |
| Repository chat | Completed; described the project but did not explicitly give the requested `/api/v1` prefix. | 781 / 105 |
| Bug detection | Completed; no concrete bug finding returned from the selected context. | 846 / 84 |
| Security analysis | Completed; one low-severity AI security finding and recommendations persisted. | 929 / 311 |
| Test generation | Completed; one artifact persisted at `backend/tests/test_workspace_generated_proposal.py`. It calls `clone_repository` with the wrong signature and is not considered a valid test proposal. It was not executed. | 850 / 318 |
| Code optimization | Completed; one low-severity maintainability finding persisted. | 840 / 258 |
| Documentation | Completed; a 71-word draft was returned in the run result and was not written to repository files. | 780 / 193 |
| Code fixing | Completed and added one low-severity security finding, but returned no unified diff and created no code-change proposal, despite its summary claiming a proposal. No code was changed. | 960 / 251 |

The seven completed agent records total **5,986 prompt / 1,520 completion tokens**. The failed run has no stored usage. The backend may retry up to twice; usage for malformed responses/retries is not persisted, so these figures are recorded usage, not a complete provider billing total.

### Dashboard and workflows

- The live API and frontend dashboard agreed on actual persisted statistics after the agent runs: **2 repositories, 2 analyses, 1 completed analysis, 0 failed analyses, 212 findings (101 bugs, 110 security, 1 optimization), 0 critical, 0 high**. The original static analysis summary remains 209 findings; three AI findings were added during agent runs. An unrelated pre-existing queued repository record was left untouched.
- The repository has **0 code-change records**, so live acceptance/rejection could not be exercised. Focused mocked-provider tests verify acceptance/rejection transitions and local PR-draft approval without publishing a PR.
- No generated test was executed, no proposal was applied, and no PR was created or published.
- The saved provider/model selection was restored to `openai` / `gpt-4o-mini`. The original API still reports Gemini unavailable because it was not restarted; its provider configuration was not otherwise modified.

### Integration fixes and remaining blockers

- Removed Gemini's oversized response schema while preserving local Pydantic validation, documented the required agent JSON contract, and capped Gemini output.
- Updated context filtering for explicit sensitive/dependency/generated paths, and allowed generated test paths nested under repository test directories such as `backend/tests/`.
- Code-fix runs now require a non-empty diff to be treated as successful; a missing diff produces an explicit failure instead of a success-shaped run.
- Final focused backend verification: **13 passed, 4 dependency/framework deprecation warnings** using an isolated temporary SQLite database.
- Remaining: safely reload the original port-8000 backend to expose Gemini there; obtain a successful repository-understanding response and a valid code-fix diff; then perform live accept/reject review transitions. The generated test artifact needs human correction before any execution. The unknown listener was not killed, and the original frontend/backend were left running on `127.0.0.1`.

## Final integration verification — 2026-12-05

### Working URLs and environment

- Frontend: `http://127.0.0.1:5173/`. The confirmed repository Vite process was restarted on loopback with the process environment `VITE_API_BASE_URL=http://127.0.0.1:8001/api/v1`; no URL was hardcoded into source or `.env`.
- The supported frontend setting is `import.meta.env.VITE_API_BASE_URL` in `frontend/src/api/client.ts`; `.env.example` still documents the default port 8000.
- Latest-code backend: `http://127.0.0.1:8001`, started from the `backend` working directory with `python -m uvicorn app.main:app --host 127.0.0.1 --port 8001`. `/api/v1/health` returned `ok`.
- Browser-origin requests from port 5173 to port 8001 successfully fetched health, dashboard statistics, and repositories (HTTP 200), verifying CORS and frontend/backend connectivity. The UI showed “API connected.”
- Original backend port 8000 remains untouched. Its listener could not be positively identified; it still reports Gemini unavailable. Do not terminate it.
- The root `.env` is ignored by Git and has a non-empty `GEMINI_API_KEY`; the credential value was not read or displayed.

### Provider and persisted repository data

- Selected `gemini` / `gemini-2.5-flash` through the latest backend; a separate GET and the Settings UI both confirmed the selection persisted and Gemini is configured.
- The existing repository, pinned analysis `0fc851297d2b9fbf343728b7b988f8d2fb631d8f`, and unrelated queued repository were still present after the backend switch. Dashboard remained **2 repositories, 2 analyses, 1 completed analysis, 0 failed analyses, 212 findings** (101 bugs, 110 security, 1 optimization; 0 critical/high). No database records were deleted.

### Approved bounded live agent runs

One run each was approved and submitted with a 512-token context budget and 512-token Gemini output cap. Agent retries remain bounded by backend configuration.

| Agent | Actual result | Prompt / completion tokens |
|---|---|---:|
| Repository Understanding | Completed with valid structured output; summary present, 0 findings, 2 recommendations. | 743 / 211 |
| Code Fixing | Failed closed: selected low-severity Bandit B603 finding at `backend/app/services/workspace.py:65` did not justify a concrete patch; returned no unified diff. No code-change record was created. | 1,109 / 292 |
| Test Generation | Completed with one proposal at `backend/tests/test_workspace_generated_proposal.py`. Application validation and independent AST parsing passed; it imports `app.services.workspace.clone_repository` and calls it with all three required arguments (`github_url`, `commit_sha`, `workspace`). | 971 / 274 |

These three runs used **2,823 prompt / 777 completion tokens**. Combined with the previously recorded seven completed runs (**5,986 / 1,520**) and the prior Gemini smoke request (**30 / 30**), this is recorded usage only; earlier failed-run/retry usage is unavailable.

The Testing UI showed two saved artifacts with the same display path: the new valid three-argument proposal and an older invalid proposal. The older record was preserved. Neither proposal was executed.

### Code Fixer and review workflow

- At that earlier verification point, the Code Fixer UI showed “No AI-generated patch yet”; the latest run had no diff preview and the API returned **0 code-change records**.
- At that point, live approve/reject actions could not be exercised without a real proposal. Existing automated tests covered review-state transitions.
- No generated patch was applied, no repository or generated test code was executed, and no pull request was created or published.

### Other verification and remaining blockers

- Previously completed local checks remain: backend suite **42 passed, 4 deprecation warnings**; frontend production build and ESLint passed.
- At that earlier checkpoint, Repository Understanding and Test Generation fixes were verified live and Code Fixing returned no diff for the available false-positive finding. A later controlled-fixture run is recorded below.
- The original port-8000 process remains unidentified. Docker/PostgreSQL and production authentication/authorization remain unverified.

## Database incident response and test isolation — 2026-12-06

### Preservation and recovery assessment

- The earlier unsafe full-suite run used an autouse fixture in `backend/tests/test_api.py` that deleted rows from the shared `backend/devpilot.db`. Before that run, the live API reported **2 repositories, 3 analyses, and 423 findings**. Afterward, the database contained **1 repository, 1 analysis, and 0 findings**; it had no persisted provider setting, agent runs, code changes, or generated test artifacts. These remaining rows were not deleted or rewritten during this response.
- A consistent, timestamped SQLite backup was created with Python's SQLite `Connection.backup()` API at `%LOCALAPPDATA%\DevPilot-AI\backups\devpilot-live-20261206-000141+0530.sqlite3`. Its integrity check returned `ok`; SHA-256: `e6efd34714b44431339fbbb4d97c4003fb97a1ddeafcc59d4b09fada3f6254ed`. The backup reflects the already-deleted state, not the pre-incident data.
- No `-wal` or `-shm` sidecars were present during the initial inventory. No older project or local-app SQLite backup was found. Windows shadow-copy enumeration was unavailable with the current permissions; the `openfiles` query returned access denied. OneDrive version history was not accessed.
- The backup reports **73 freelist pages** and `secure_delete=0`. Carving was performed only on byte-verified copies of both backups; the original backups and live database were not modified. The same **411 unique, schema-valid finding rows** were recovered from both copies into `%LOCALAPPDATA%\DevPilot-AI\recovery\carved-findings-20261206-002726.sqlite3` (integrity `ok`; SHA-256 `2e137cf0e49b85141f2c9c233629dc51d8461ddf30de06fb0797a53dbd358a06`). No repository or analysis rows were reconstructed. The recovered findings refer to **2 distinct analysis IDs**, neither of which exists in the post-incident snapshot; **12 of the 423** pre-incident findings remain unaccounted for. This is partial forensic recovery only, not a complete or merge-ready application database.

### Database consumers and service preservation

- Windows Restart Manager identified the DevPilot Uvicorn backend on `127.0.0.1:8001` and a separate Python process as consumers of `backend/devpilot.db`. The second process's purpose could not be established without exposing its command line; it was left running.
- The frontend remained on `127.0.0.1:5173`. The unidentified process listening on port 8000 was not stopped or modified.
- A follow-up backup after Gemini configuration was persisted is `%LOCALAPPDATA%\DevPilot-AI\backups\devpilot-post-config-20261206-001838+0530.sqlite3`; its integrity check returned `ok`. It contains the same repository/analysis/finding counts and the selected provider/model.

### Test isolation and data-protection verification

- Added `backend/tests/conftest.py`. It sets a unique per-run SQLite `DATABASE_URL` in the system temp directory before application modules are imported, overrides FastAPI's `get_db` dependency, verifies the engine targets the test-owned file, and cleans only that database and its known SQLite sidecars.
- Added a fail-closed test database guard and regression coverage. Both database-clearing autouse fixtures require the guard before initializing or deleting rows. The regression test also verifies that a non-test engine is rejected without opening or creating its database.
- The two focused isolation tests passed. The full backend suite then passed: **45 passed, 4 dependency/framework deprecation warnings**. No test-owned temporary database directory remained.
- A consistent pre-test SQLite snapshot and a post-suite snapshot had the same SHA-256 (`e6efd34714b44431339fbbb4d97c4003fb97a1ddeafcc59d4b09fada3f6254ed`) and identical bytes. Both report 1 repository, 1 analysis, 0 findings, and no stored provider row. This verifies the isolated test suite did not alter the live SQLite database.
- After that comparison, Gemini / `gemini-2.5-flash` was restored through `PUT /api/v1/ai/config`; a separate GET confirmed the saved selection and configured provider. The post-configuration backup records one AI configuration row. Repository/analysis/finding counts remain unchanged. No live Gemini generation request was made.

### Code Fixing regression results

- Code Fixing now accepts one structured edit with an exact repository-relative path, 1-based inclusive line range, expected source text, and replacement text. The backend checks the selected finding path and lines, verifies the source context, constructs a deterministic unified diff, and runs `git apply --check` against the pinned snapshot without applying it.
- A `no_fix_needed` response is distinct from malformed output: an explicit no-fix result completes without a proposal; missing or contradictory edit data fails closed.
- Mocked regressions validated the generated path and hunk, stale source context rejection, proposal creation, separate acceptance and rejection decisions, and unchanged source files. No generated code was executed.
- Two earlier approved live Code Fixing runs against the fixture failed diff applicability validation; one recorded **1,026 prompt / 330 completion tokens**, and the second run's usage was unavailable. The later approved run and UI verification are recorded below.

### Recovery status

- The final static verification and test results are recorded below. The previous post-incident recovery findings remain in the separate forensic database; no carved rows were merged or restored.

## Authorized static reanalysis and final verification — 2026-12-06

### Preservation and repository analysis

- Before new application writes, a consistent backup was created at `%LOCALAPPDATA%\DevPilot-AI\backups\devpilot-pre-reanalysis-20261206-003245+0530.sqlite3`. It passed SQLite integrity and foreign-key checks. It preserved an unrelated pre-existing queued repository and its analysis, along with Gemini / `gemini-2.5-flash`.
- The existing repository was **not** the authorized project. The authorized `anushrij16/DevPilot-AI` repository was registered once; no duplicate existed. A fresh analysis completed at commit `0fc851297d2b9fbf343728b7b988f8d2fb631d8f`.
- AST and Bandit completed successfully, recording **209 findings: 101 bug-category and 108 security-category**. Database inspection confirmed 209 distinct fingerprints, all findings linked to the new completed analysis and that analysis linked to the authorized repository; `PRAGMA foreign_key_check` reported **0 violations**.
- The persisted dashboard matches the database: **2 repositories, 2 analyses, 1 completed analysis, 0 failed analyses, 209 findings (101 bugs, 108 security), 0 critical/high findings**. The unrelated pre-existing queued repository row and its analysis were preserved.
- Most results are heuristic warnings: the 101 AST bug-category results are all `assert` warnings, while Bandit reports 101 additional `assert` warnings, 4 subprocess-input warnings, 2 subprocess-module warnings, and 1 low-confidence hardcoded-password warning in a test. No high-severity or clearly actionable production bug was found. These scanner outputs are actual results, not manually added findings.
- The post-analysis baseline backup `%LOCALAPPDATA%\DevPilot-AI\backups\devpilot-post-reanalysis-20261206-003800+0530.sqlite3` passed integrity and foreign-key checks. It records the selected provider/model and the actual scan results.

### Code Fixing verification before the approved live run

- The controlled fixture is `import ast` plus `parse_value(source)` returning `eval(source)`. The real AST analyzer identifies the unsafe call. A focused regression validates the structured replacement with `ast.literal_eval`, deterministic unified-diff headers/context, `git apply --check`, and unchanged fixture contents; **1 passed**. No fixture or generated code was executed.
- The isolated mocked Code Fixing tests verify proposal creation, separate acceptance and rejection decisions, and unchanged source files. The Code Fixer page on `127.0.0.1:5173` displays the 209 real findings; at the time this section was written, no live proposal had been created.
- Because the actual repository results are low-confidence heuristics rather than a genuine fixable production defect, the user approved one bounded Gemini Code Fixing run on this controlled fixture. The result and isolated UI verification are recorded in the final section below.

### Final regression and data-protection checks

- Targeted isolated Code Fixing/isolation tests: **6 passed**; controlled-fixture regression: **1 passed**.
- Final complete backend suite: **46 passed, 4 deprecation warnings**. It used the unique temporary test database configured before application imports.
- Frontend production build (`npm run build`) and ESLint (`npm run lint`) both passed. The working frontend `127.0.0.1:5173` returned HTTP 200; backend `127.0.0.1:8001` returned healthy.
- Consistent pre-suite and post-suite backups were byte-identical (SHA-256 `3a2822457b55110185108a30f099b15734851207f05dff70d8d468bd81d54f71`). Both contain **2 repositories, 2 analyses, 209 findings, 1 AI configuration**, with Gemini / `gemini-2.5-flash`; counts, settings, and foreign-key state did not change during tests.
- The final post-test snapshot is `%LOCALAPPDATA%\DevPilot-AI\backups\devpilot-final-test-snapshot-20261206-004500+0530.sqlite3`. Git ignore rules cover `.env` files except `.env.example`, SQLite databases and sidecars, `backups/`, `recovery/`, cloned `workspaces/`, temporary files/directories, credentials, and key files; `node_modules/` and `frontend/dist/` are also ignored. Existing backups and the carved recovery database are outside the repository; no credentials, database files, backups, recovery databases, or cloned repositories are tracked.
- Port 8000 was not stopped. No project code was committed or pushed.

### Approved live Code Fixing run and cleanup

- After explicit approval, one Gemini / `gemini-2.5-flash` Code Fixing agent run used an isolated temporary backend, SQLite database, and UI on loopback ports 8002 and 5174. The controlled source contained the AST-detected `eval` call in `unsafe.py`; Gemini proposed replacing it with `ast.literal_eval`.
- The generated unified diff appeared in the Code Fixer UI at `http://127.0.0.1:5174/#/fixes` with status `proposed`. `git apply --check` exited successfully against the original fixture snapshot. The fixture source remained unchanged; the patch was not applied and no generated or repository code was executed.
- Provider-reported usage for this run was **740 prompt / 275 completion tokens**; elapsed time was **7,891 ms**. No additional live generation run was made. This is measured usage for the completed run; no cost estimate is reported.
- Separate mocked isolated tests verified proposal creation, approval, rejection, and unchanged source files. The live proposal was left `proposed`; no live approve/reject action was taken.
- The temporary backend/UI processes were stopped by their verified PIDs and their fixture/log directory was removed. The main frontend at `http://127.0.0.1:5173/` and backend health endpoint at `http://127.0.0.1:8001/api/v1/health` returned HTTP 200 afterward. The unidentified port-8000 service was not stopped or modified.
- The post-live-run main-database snapshot `%LOCALAPPDATA%\DevPilot-AI\backups\devpilot-post-codefix-main-20261206-004800+0530.sqlite3` is byte-identical to the post-suite snapshot (SHA-256 `3a2822457b55110185108a30f099b15734851207f05dff70d8d468bd81d54f71`). Existing backups and the carved-findings database were preserved.

### Portfolio screenshots and remaining UI limitation

- Captured actual localhost screenshots for the dashboard, repository explorer, Bug Detector, Security Scanner, AI agents, and Code Fixer under `docs/screenshots/`. The unrelated queued repository name was redacted from the dashboard image. The Code Fixer screenshot shows the main application; the approved live proposal was displayed separately in the isolated temporary UI described above.
- No live AI calls were made during screenshot capture. The dashboard shows aggregate totals of 101 bug-category and 108 security-category findings. Bug Detector currently shows 47 and Security Scanner 53 because the frontend requests only the first 100 findings across categories; the API exposes cursor pagination, but the UI does not yet load subsequent pages. This is a known display limitation, not missing persisted findings.
