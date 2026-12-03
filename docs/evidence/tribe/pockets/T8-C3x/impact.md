# T8-C3x · Impact list (written before the edit, 2026-12-03)

Baseline `5308a5f`. Read only outside the freeze list. Code read in full: `platform_flags/guard.py`, `observe.CanaryRoute`,
`identity/actor.IdentityRoute`, `identity/routes.any_sign_in_on`, `integrations/state.require_provider`,
`platform_export/router.export_no_slash`, FastAPI 0.110.1 `routing.get_request_handler`, Starlette 0.37.2 `Router.app`.

## 1. Guarded, hidden and declared routes
| Route | Class | Gate | Body field? |
|---|---|---|---|
| `GET/POST /api/v1/flags/test/guarded`, `GET …/test/child` | FlagRoute | `require_flag` | no |
| `GET /api/v1/release/test/canary` | CanaryRoute | `require_flag` | no |
| `GET /api/v1/integrations/aitools-link` | CanaryRoute | `require_flag` | no |
| `POST /api/v1/integrations/webhooks/test.webhook` | CanaryRoute | `require_provider` (named `require_flag[…]`) | no (reads raw bytes after the gate) |
| `POST /api/v1/auth/email/request`, `/email/verify` | IdentityRoute | `require_flag(identity.email_otp)` | **yes** |
| `POST /api/v1/auth/google/exchange` | IdentityRoute | `require_flag(identity.google)` | **yes** |
| `POST /api/v1/auth/session`, `/refresh` | IdentityRoute | `any_sign_in_on` | **yes** |
| `GET /api/v1/auth/me`, `POST /signout` | IdentityRoute | `any_sign_in_on` | no |
| rehearsal dummy `/api/v1/release/test/dummy` (exists only mid-rehearsal) | FlagRoute | `require_flag` | no |
- Hidden/declared: the 26 rows in `backend/tests/harness/added_routes.py`; export and probe routes self-gate inside the handler (no flag).
- Class chain: `FlagRoute` → `CanaryRoute` (measures status/latency around FlagRoute's wrapper) → `IdentityRoute`.

## 2. Order today: body before the flag
- `get_request_handler` reads and JSON-parses the body (`await request.body()` / `request.json()`) **before**
  `solve_dependencies`, where the gate runs. Malformed JSON → `RequestValidationError` (422 `json_invalid`); any other
  parse error → `HTTPException(400, "There was an error parsing the body")`. Valid JSON with a wrong schema on a flag-off
  route is already 404 (the gate raises before body validation errors are raised).
- So only the 5 body routes above leak (measured live in C2: `POST /api/v1/auth/email/request` `{bad` → 422).

## 3. Slash redirect
- Starlette `Router.app`: if no route matches and `redirect_slashes` is on, it retries with the slash toggled and answers
  307. `FastAPI()` in `server.py:55` takes the default (on). Included routers are flattened into `app.router`, so only
  the app router's flag matters.
- Measured live: `GET /api/v1/auth/me/`, `/api/v1/release/` → 307; `GET /api` → 307 to `/api/`.

## 4. Export no-slash redirect (decision 0003, REQ-36)
- `platform_export/router.py:127` `export_no_slash` is an explicit route on `/api/v1/export` for all methods: 307 to
  `/api/v1/export/` on preview hosts, `HTTPException(404)` elsewhere. It doesn't depend on `redirect_slashes`.

## 5. Clients (read only)
- No trailing-slash API calls and no bare `/api` calls in `mobile/` or `frontend/` (grep: 0 hits outside `node_modules`).
