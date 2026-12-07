# P002 A: scope restated (2026-12-07)

E3's P002 brief (root message accepting P001) is the approval of this scope; it is restated here so the close can be checked against it.

**In scope**
- The monorepo spine beside the frozen legacy app: `/app/apps/api` (NestJS 11), `/app/apps/worker`, `/app/apps/web` (placeholder only), `/app/packages/{contracts,validators,policy,fixtures}`, `/app/db/migrations`.
- Platform behaviour only: `GET /api/health` (real PostgreSQL round-trip), `GET /api/openapi.json` (OpenAPI 3.1), RFC 9457 problems, correlation ids, log redaction, one config registry, worker skeleton with graceful SIGTERM, graceful API shutdown, rate limit, CORS allowlist, `no-store`, 64 KB body ceiling.
- A test-only validation probe (`apps/api/src/testing/`), enabled by `API_ENABLE_TEST_PROBE=1`, absent from the production build (`tsconfig.prod.json`).
- The preview `/api` switch through the P001 ADR decision (a) shim at `backend/server.py`, with a one-command rollback.

**Out of scope**
- **No business tables.** The only migration (`0001_platform_jobs`) creates the platform job queue (`platform.jobs`) and worker heartbeats; neither holds user, campus, work or money data.
- No change to `/app/backend` except `server.py`, none to `/app/frontend`, `/app/mobile` or any `.env`. P003 is not started.
