# T8-C2 · Impact list (written before the edit, 2026-12-03; grep output capped)

Baseline `1e99a3e`. Greps run from `/app`. Read only outside the freeze list.

## 1. 404 / 405 producers in `backend/` (non-test)
| Where | What | Effect of C2 |
|---|---|---|
| `modules/platform_flags/guard.py:35` `problem_404` | the canonical body | reused by the new handler; unchanged |
| `modules/platform_export/router.py:87,152,155` | `HTTPException(404, "Not Found")` | now the canonical 404 (REQ-33) |
| `modules/platform_probe/routes.py:36` | `HTTPException(404, "Not Found")` | now the canonical 404 (REQ-33) |
| Starlette router (no code) | unknown path 404, wrong method 405 + `Allow` | now the canonical 404, no `Allow` (REQ-31/32) |
| `modules/integrations/webhooks.py:42,94` | own `problem(404)` **without `instance`**, returned directly | not touched by C2 (not an exception); residual, see results.md |
| `modules/platform_release/rehearsal.py:137` | waits for a 404 that is **not** problem+json after the revert step | will no longer see one: the P5 rehearsal tool needs an update (outside C2) |
| `modules/identity/*` | 401/403/429/503 via own `AuthRefused`/`Refused` → `problem()` | not `HTTPException`; never reaches the handler |
| `modules/platform_flags/routes.py:41` | 503 problem `JSONResponse` | not an exception; unchanged |

## 2. Tests that assert `{"detail": "Not Found"}`, `Method Not Allowed`, a 405 or a byte-equal unknown-route body
| Test | Uses `server.app`? | Effect |
|---|---|---|
| `backend/tests/harness/checks.py:218` `api.unknown_route_denied` | yes (harness copy) | updated in this pocket to the canonical body |
| `backend/tests/test_tribe3_probe_journeys.py:75,87,92,242` (`r.text == unknown.text`) | yes / live | updated in this pocket: equal with `instance` value ignored |
| `backend/modules/platform_export/tests/test_no_slash.py:26` (`r.content == unknown.content`) | yes | **fails by design** (instance differs by path); outside the freeze, needs a ruling |
| `backend/modules/platform_export/tests/test_host_guard.py:96,117` | no (own `FastAPI()`) | unaffected |
| `backend/modules/platform_probe/harness_checks.py:59` | no (own `probe_app()`) | unaffected |
| `backend/tests/test_tribe5_flags_api.py:97` | live, flag-off route | unaffected (already canonical) |
| `backend/e1_tests/*` | — | no match |

## 3. Clients (`mobile/`, `frontend/`; read only)
- No client reads `.detail` of an error, no client checks 405 (`grep -E "\.detail\b|405|Method Not Allowed"`: 0 hits outside `node_modules`).
- `mobile/src/features/aitools-link/tools-row.tsx:24` and `frontend/src/features/aitools-link/tools-row.jsx:17` check `status === 404` only: unaffected.
