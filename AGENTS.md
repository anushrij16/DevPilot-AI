# Agent Working Agreement

## Shared contracts

- Read `ARCHITECTURE.md` before implementing a feature. Treat its `/api/v1` routes, DTO names, status values, and data model as the shared integration contract.
- Keep provider credentials server-side and load configuration from environment variables. Never add keys, tokens, or real `.env` files to source control.
- Generated fixes are proposals. Do not silently execute repository code or apply patches.

## Implementation practices

- Keep frontend changes in `frontend/` and Python API/domain changes in `backend/`; do not create a second nested project root.
- Use typed React/TypeScript and Pydantic/SQLAlchemy types. Prefer small feature-owned modules over cross-layer coupling.
- Add focused tests for new behavior. Frontend and backend agents should use the contracts in `ARCHITECTURE.md`, not invent parallel shapes.
- Surface actionable errors; do not silently swallow integration or validation failures.
- Keep changes scoped, document environment changes, and update `TASKS.md` when work is completed or blocked.

## Verification

- Frontend: `cd frontend; npm run build; npm run lint`
- Backend: `cd backend; python -m pytest`
- Full local stack: copy `.env.example` to `.env`, set a local password, then `docker compose up --build`.

## Parallel work boundaries

The frontend, API/domain, AI integration, and quality work streams in `TASKS.md` can proceed in parallel against the shared contracts. Coordinate any contract change before implementation diverges.
