# 0002 · OpenAPI served at `/api/openapi.json`
- Status: Accepted
- Date: 2026-12-03 (UTC)
- Deciders: builder E1; approved by the owner through root (Tribe 1 ruling 1: "shared-contract pocket … OpenAPI/docs configuration lines only, additive")
- Pocket / phase: Tribe 2 P0, commit `3fcda8252f15b11488b493c1d60e790c4c5a8eaf`

## Context
- At baseline `e1070db`, `GET /api/openapi.json` returned 404, both directly and through the public ingress (observed, `docs/evidence/tribe/phase-001/route-matrix.md` §1).
- FastAPI served the schema only at `/openapi.json`. The ingress sends only `/api/*` to the backend, so publicly that path returned the web app's HTML (observed).
- Independent testers and the Tribe 12 contract-parity check need the schema at a public, stable path (reported, `plan/03-emergent-fit.md` §2).
- A first option was considered: move it with `FastAPI(openapi_url="/api/openapi.json")`. It was rejected, because it would remove the existing local routes `/openapi.json`, `/docs`, `/docs/oauth2-redirect` and `/redoc`. That breaks REQ-2 ("every existing route responds exactly as before").

## Decision
Two routes are **added** to `backend/server.py`, with 2 import lines and 2 small functions after `app.include_router(api_router)`:
- `GET /api/openapi.json` returns `app.openapi()`, the very same document as `/openapi.json`.
- `GET /api/docs` returns Swagger UI pointed at `/api/openapi.json`.

Both use `include_in_schema=False`, so the OpenAPI document itself is unchanged. The built-in routes stay where they were.

## Consequences
- **Easier:**
  - The schema is now reachable publicly at `$EXPO_PUBLIC_BACKEND_URL/api/openapi.json` (200, JSON, paths `/api/` and `/api/status`).
  - The harness checks this on every run (`api.openapi_public`), as well as local equality with `/openapi.json` and schema equality with baseline.
- **Unchanged:**
  - All 11 baseline route/method pairs.
  - The OpenAPI document.
  - The bodies of `GET /api/` and `GET /api/status`, and the shape of `POST /api/status`. All are proved by the harness parity checks.
- **Accepted risk:** the `/api/docs` page loads Swagger UI's JS/CSS from the CDN that FastAPI uses by default. The JSON document has no external dependency.
- **Future:**
  - New routes go under `/api/v1/<module>/` (golden rules) and appear in this same document automatically.
  - If server-side flags (Tribe 5) ever need to hide docs, that is a new record superseding this one.
- **Rollback:** `git revert 3fcda82` removes the two routes. Nothing else depends on them except harness checks, which would then report `test failure`, correctly.
