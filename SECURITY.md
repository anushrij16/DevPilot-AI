# Security

## Security posture

DevPilot is a local, single-user development tool, not a production or multi-tenant service. The API rejects non-loopback clients and the Windows startup script binds both servers to `127.0.0.1`. Do not change these bindings or expose the service to a LAN/public network until authentication, repository authorization, and deployment controls are implemented and reviewed.

## Implemented safeguards

- Repository registrations accept HTTPS GitHub owner/repository URLs only. Clone handling rechecks the exact host, scheme, port, path, and credentials before invoking Git with an argument list and a timeout.
- API request bodies are limited to 1 MiB. Per-process sliding-window limits allow up to 600 read and 120 write requests per minute per local client.
- Responses set `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: no-referrer`. The Docker Nginx frontend sets a restrictive Content Security Policy.
- File browsing and AI-generated file paths reject traversal, drive paths, symbolic links, oversized previews, and files outside the selected analysis workspace.
- Repository analysis runs Python AST and Bandit; it does not import, build, or execute repository code. Generated tests are stored as artifacts, not run.
- Generated diffs are persisted as proposals. Acceptance/rejection changes review metadata only. PR drafts and approvals remain local; no remote GitHub action is implemented.
- Provider keys are loaded from backend environment configuration and are never saved in SQLite or returned to the frontend. Provider errors are logged without exception messages or response bodies. Common secret patterns are redacted before AI context transmission.
- User and repository prompts, repository files, model output, and generated artifacts are treated as untrusted. Agent execution has no tools.
- Duplicate queued/running repository analyses are rejected; analysis exceptions are persisted as failed.

## Current gaps and residual risk

- There is no login, CSRF/session identity, tenant isolation, or ownership check per repository. Loopback-only access is the present single-user boundary, not application authentication.
- A local process/browser with access to the user's account can still call the API. Rate limits are in-memory and reset on process restart; they are not a production abuse-control system.
- Secret redaction is heuristic and cannot guarantee removal of every credential format. Review provider-bound context and use least-privilege credentials.
- Git clone is time-limited, but there is no isolated container/worker or hard disk quota. Never run repository tests/builds through this service.
- Prompt-injection mitigations are instruction/data separation and no agent tools; they cannot guarantee model obedience. Never grant the model automatic write or execution capabilities.
- PostgreSQL connection configuration, Docker deployment, dependency CI, live provider behavior, and multi-user authorization are not verified in this environment.

## Credential handling

Put `OPENAI_API_KEY`, `GEMINI_API_KEY`, and optional `GITHUB_TOKEN` only in the ignored project-root `.env` file or a secure backend environment. Do not send secrets through chat, screenshots, issue trackers, CI logs, or frontend configuration. `.env.example` contains placeholders only.

## Reporting

Do not include real credentials, private source, or exploit payloads in a report. Include the affected route/component, reproducible non-sensitive steps, expected vs. actual behavior, and environment details. See [DEPLOYMENT.md](DEPLOYMENT.md) for release blockers.
