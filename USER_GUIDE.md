# User Guide

## Start the application

From the project root in PowerShell, start the services with `.\start-dev.ps1`. This runs only on loopback:

- Frontend: `http://127.0.0.1:5173/`
- Backend health: `http://127.0.0.1:8000/api/v1/health`
- OpenAPI documentation: `http://127.0.0.1:8000/docs`

Stop the recorded services with `.\stop-dev.ps1`.

## Screens

1. **Overview:** persisted dashboard counts, recent repository analysis state, and latest agent activity.
2. **Repositories:** register a GitHub HTTPS URL and start static analysis.
3. **Repository Explorer:** browse files from the latest completed analysis and optionally select context files for an agent.
4. **Bug Detector:** review bug-category static/AI findings and request an explanation or proposed fix.
5. **Security Scanner:** review security-category AST/Bandit/AI findings.
6. **Code Fixer:** select a finding, request a diff, inspect it, and accept or reject the proposal.
7. **Testing:** generate and inspect persisted Pytest proposals. DevPilot does not execute them.
8. **AI Agents:** choose one of eight agents, review status/output/timing/token counts, or ask repository chat a question.
9. **Documentation:** request a repository-aware document and inspect its output as a proposal.
10. **Pull Requests:** prepare and locally approve draft metadata from an accepted proposal. Nothing is sent to GitHub.
11. **Settings:** select the provider/model. This screen does not accept or display API keys.

Use the sidebar or the Search button (`Ctrl K`) to navigate between screens.

## Register and analyze a repository

1. Open **Repositories** and enter an HTTPS GitHub `owner/repository` URL.
2. The backend retrieves repository metadata and stores it locally.
3. Select **Analyze**. The API resolves a commit and queues a clone/static scan.
4. Watch the analysis state in the page header and Dashboard. Concurrent analysis requests for the same repository are rejected.
5. Inspect findings, explorer files, and the persisted result. A failed scan displays an error status; it is not reported as clean.

Repository access is determined by the backend's GitHub access (public repositories need no token; private repository access requires a narrowly scoped backend token). This local app has no user login or ownership authorization; only use it on a trusted local machine.

## Use AI safely

Configure `OPENAI_API_KEY` or `GEMINI_API_KEY` in the project-root `.env` on the backend machine; never paste credentials into chat or Settings. The Settings page reports whether provider credentials are configured without revealing them. Restart the backend after changing environment values.

Complete an analysis before starting an agent. The repository explorer can select context files; otherwise the backend chooses bounded source/context files. Common secret-looking values are redacted, but this is heuristic. Do not include secrets in prompts or repository fixtures.

AI output, diffs, generated tests, and documentation are proposals. Review content before use. Approving a code proposal records review state but does not apply the diff. Approving a pull-request draft is local only.

## Troubleshooting

- **Backend unavailable:** check `http://127.0.0.1:8000/api/v1/health`; inspect `%LOCALAPPDATA%\DevPilot-AI\backend.err.log`.
- **Frontend unavailable:** inspect `%LOCALAPPDATA%\DevPilot-AI\frontend.err.log`; ensure ports 5173/8000 were free before launch.
- **Provider unavailable:** check the backend `.env` locally and Settings provider status. Do not send the key in chat or logs.
- **Repository clone failed:** verify Git is installed and the backend can access GitHub and the selected repository.
- **No findings:** this means the configured static checks returned no findings; it is not proof of absence of defects.
- **Test artifacts:** generated tests are untrusted proposals and are not executed.

For current validation scope and known limitations see [TEST_REPORT.md](TEST_REPORT.md) and [SECURITY.md](SECURITY.md).
