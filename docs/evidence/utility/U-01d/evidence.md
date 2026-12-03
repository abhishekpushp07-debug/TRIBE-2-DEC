# Utility U-01d · No-slash export path fails closed: evidence

Date (UTC): 2026-12-03. Labels: **[observed]** seen in this run · **[inferred]** concluded. Decision: `docs/decisions/0003a-export-preview-only.md` (its "Residual leak" consequence is closed by this pocket).

## Change
| Path | Change | Label |
|---|---|---|
| `backend/modules/platform_export/router.py` | new route `/api/v1/export` (all methods, `include_in_schema=False`). It calls the same `_preview_only()` guard: refused requests get a plain 404; preview `GET` gets a 307 with relative `Location: /api/v1/export/` | [observed] |
| `backend/modules/platform_export/tests/test_no_slash.py` | new, 26 test cases, run against the real `server.app` | [observed] |
| `backend/tests/harness/checks.py` | +1 line: `ADDED_PATHS \|= {"/api/v1/export"}` citing 0003a | [observed] |

## Results
| Check | Result | Label |
|---|---|---|
| `Host: billpe.ai`, `/api/v1/export` | 404, body byte-identical to an unknown path; no `Location` header | [observed] |
| `Host: tribe-campus.emergent.host`, `/api/v1/export` | 404, identical to an unknown path | [observed] |
| empty `Host`, `/api/v1/export` | 404, identical to an unknown path | [observed] |
| tests for `GET`/`HEAD`/`POST`/`OPTIONS` × 6 non-preview header sets (incl. spoofed preview `X-Forwarded-Host`, `Forwarded`) | all 404, identical to unknown | [observed] |
| public preview, `/api/v1/export` | 307 → `/api/v1/export/`; following it ends on 200 | [observed] |
| OpenAPI document | still has no export paths | [observed] |
| `pytest` (full suite) | 115 passed | [observed] |
| harness `read-only` / `--self-test-break-control` / `synthetic-write` | exit 0 / 2 / 0: `run_20261203t084453z_2564cd.json`, `run_20261203t084455z_3d64c6.json`, `run_20261203t084456z_98b08c.json` | [observed] |

The shared backend was not stopped or restarted for this pocket; uvicorn's own reload picked up the change [observed].
