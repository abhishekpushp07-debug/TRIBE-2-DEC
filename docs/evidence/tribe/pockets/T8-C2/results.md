# T8-C2 · One 404 shape · Results (2026-12-03)

Baseline `1e99a3e`. Labels: **measured** (run in this session), **inferred** (from code), **guessed**.

## Change
- `backend/server.py`: one handler `api_not_here` + one `app.add_exception_handler(StarletteHTTPException, …)`.
  Under `/api` (path `/api` or `/api/…`), status 404 or 405 → `platform_flags.guard.problem_404(path)` (no copy of the
  body). Every other status → `fastapi.exception_handlers.http_exception_handler` (FastAPI's own default).
- Backend `--reload` picked it up; no restart was needed (measured: live unknown path answered problem+json at once).

## Red → green (measured, `tests/test_t8c2_one_404.py`, `-n 0`)
- Before the handler: 14 failed, 5 passed. Q-6: 117 of 158 probes differed.
- After: 19 passed. Q-6: 158 probes over 30 `/api` routes × 6 methods (10 served pairs excluded): **0 differences**.

## Q-6 detail (measured)
- Meter as written (`instance` ignored): **0**.
- Stricter variant (`instance` key must be present in both): **9**, all under `/api/v1/integrations/webhooks/`
  (`{provider}` × GET/POST/PUT/PATCH/DELETE and `test.webhook` × GET/PUT/PATCH/DELETE). Cause:
  `modules/integrations/webhooks.py:94` returns its own problem 404 without `instance`. Outside the C2 boundary;
  pinned in the test as `STRICT_RESIDUAL` so any new difference fails.

## REQ-34 parity, baseline tree vs current tree, in-process (measured)
- 15 synthetic requests (401 ×5, 400, 422 ×5, flag-off webhook 404, CORS preflight allowed + refused, `GET /api/`):
  status, content-type, CORS header and body **byte-identical** (`diff` empty).
- 403 and 429: not reachable without a session / without sending real codes. Built by identity's own `problem()`
  from non-`HTTPException` errors, so they never reach the handler (**inferred**). A direct handler test proves every
  `HTTPException` with 400/401/403/409/422/429/500/503 gets FastAPI's default response (**measured**).
- `routes_digest` before and after: `sha256:e598e791…877880` (**measured**, live); the handler adds no route.

## Live probes on preview (measured): `live_probes.py` → `live_probes.json`, **18/18 pass**
- JRN-12: unknown path; flag-off `aitools-link` and `auth/me`; `POST /api/v1/release`; `POST /api/v1/auth/me`;
  `HEAD /api/v1/release`; `PUT /api/`; `DELETE /api/v1/flags`; `GET /api/v1/auth/signout` (flag on, wrong method);
  `GET /api/v1/probe/ping` (plain handler 404): all 404 problem+json, identical to unknown apart from `instance`,
  no `Allow`, no `detail`.
- JRN-13: `GET /api/`, `/api/v1/release` (digest unchanged), `/api/openapi.json`, `/api/docs` = 200; CORS preflight
  from the Expo web origin and the backend origin echoed with credentials; 401 and 422 shapes as before.
- JRN-13 "sign-in, five tabs, Profile in Expo and web": **not verified here** (backend-only pocket). No client reads
  `.detail` or 405 (impact.md §3), so unaffected (**inferred**).

## Suites (measured)
| Run | Result |
|---|---|
| `modules/platform_flags/tests` | 41 passed |
| `modules/platform_release/tests` | 46 passed, 1 failed (lockfile test, fails at baseline too) |
| `modules/integrations/tests` | 24 passed |
| `modules/identity/tests` | 37 passed |
| `modules/platform_export/tests` | 72 passed, 19 failed: 18 `test_no_slash` (caused by C2), 1 `test_harness_unchanged` (fails at baseline too) |
| `modules/platform_probe/tests` | 4 passed |
| `tests/` probe journeys + harness + C2 + CORS | 77 passed, 3 failed (hygiene, fail at baseline too) |
| Harness `--profile read-only` | exit 3 now **and at baseline**: every check passes or denies as designed (`api.unknown_route_denied` = expected denial, canonical 404); exit comes only from hygiene hits in `docs/evidence/web/phase-8w/` (web mirror evidence, committed in `79580d8`) |
| Full backend suite (once) | 367: 343 passed, 24 failed = 18 `test_no_slash` (C2) + 5 that fail at baseline + 1 `e1_tests/test_tscheck_integrations_ops.py::test_status_command_shows_full_entries` (CLI status output, no HTTP; unrelated, **inferred**) |

"Fails at baseline too" = rerun in a temporary worktree of `1e99a3e` with the same result (**measured**).

## Needs a ruling (outside the freeze)
1. `modules/platform_export/tests/test_no_slash.py:26` compares `r.content == unknown.content`; the canonical body
   carries `instance` = path, so 18 cases fail. Proposed: compare `tests.not_here.shape(r, strict=True)`.
2. `modules/platform_release/rehearsal.py:137` waits for a non-problem 404 after the revert step; it now never comes.
3. `modules/integrations/webhooks.py:94`: 404 without `instance` (Q-6 strict = 9).

## Residual route oracles, same class, outside the Q-6 meter (measured, live; unchanged by C2)
- Trailing slash: `GET /api/v1/auth/me/` and `/api/v1/release/` → 307 to the real path; `/api/v1/__nonexistent__/` → 404
  (Starlette `redirect_slashes`).
- Malformed JSON body on a flag-off POST route (`/api/v1/auth/email/request`) → 422 `json_invalid`; unknown → 404
  (FastAPI parses the body before the flag dependency). REQ-34 keeps 422 as is, so this needs its own ruling.
