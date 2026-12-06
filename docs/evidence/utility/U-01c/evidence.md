# Utility U-01c · Export page preview-only: evidence

Date (UTC): 2026-12-03. Labels: **[observed]** seen in this run · **[reported]** from root · **[inferred]** concluded.
Hosts are written by role: `<public-preview>` = the value of `REACT_APP_BACKEND_URL` without its scheme; `<internal-preview>` = the Host the pod receives. Production hosts are named as given in the brief.

## 1. Change
| Path | Change | Label |
|---|---|---|
| `backend/modules/platform_export/router.py` | `preview_host_allowed()` + `_preview_only()`, called first by both handlers; both routes accept all methods, so only GET can succeed and everything else is 404 | [observed] |
| `backend/modules/platform_export/tests/test_export.py` | the existing tests now use a synthetic preview host | [observed] |
| `backend/modules/platform_export/tests/test_host_guard.py` | new: 34 test cases | [observed] |
| `docs/decisions/0003a-export-preview-only.md` | new | [observed] |
| `docs/decisions/0003-owner-download-page.md` | note at the top plus a Status suffix only; decision text unchanged | [observed] |
| `docs/decisions/README.md` | index rows for 0003 and 0003a only | [observed] |
| `server.py`, the harness, `ADDED_PATHS` | untouched (the route/method change does not add paths) | [observed] |

## 2. Header-trust finding (preview edge)
Method: the backend was stopped for about 7 s and a throwaway header-echo process (`/tmp` only, no repository file) listened on port 8001. Three requests went through the public preview URL, then the backend was restarted. The first restart failed (BACKOFF) because the echo process was still holding the port. After killing it and restarting, the backend was RUNNING and public `GET /api/` returned 200. Total preview disruption was about 1 minute [observed].

| Client sent | Pod received `Host` | Pod received `X-Forwarded-Host` | Other | Label |
|---|---|---|---|---|
| nothing special | `<internal-preview>` (`…cluster-2.preview.emergentcf.cloud`) | `<public-preview>` | `X-Forwarded-Proto: https`; `Cf-Worker: preview.emergentagent.com`; `X-Forwarded-For` chain | [observed] |
| `X-Forwarded-Host: billpe.ai` | `<internal-preview>` | `<public-preview>`: **client value overwritten** | — | [observed] |
| `X-Forwarded-Host: <preview>, billpe.ai`, `Forwarded: host=billpe.ai`, `X-Original-Host: billpe.ai` | `<internal-preview>` | `<public-preview>`: overwritten, single value | `Forwarded` and `X-Original-Host` **passed through unchanged** | [observed] |
| direct to `localhost:8001` | `localhost:8001` | absent | — | [observed] |

Conclusions:
- On preview, the edge sets `X-Forwarded-Host` authoritatively and `Host` is the internal preview name [observed].
- Production edge behaviour is unknown until redeploy. The guard therefore also requires `Host` to agree: equal to the `X-Forwarded-Host` value, or `*.preview.emergentcf.cloud`. It treats `Forwarded` / `X-Original-Host` as ambiguous [inferred design, decision 0003a].

## 3. Curl results
Public preview (`$REACT_APP_BACKEND_URL`) [observed]:
| Request | HTTP |
|---|---|
| `GET /api/v1/export/` | 200 `text/html; charset=utf-8` |
| the 5 files | 200 each, SHA-256 identical to disk (all MATCH) |
| `GET /api/v1/export/` with client `X-Forwarded-Host: billpe.ai` | 200, because the edge overwrote the header |
| `GET /api/v1/export/` with client `Forwarded: host=billpe.ai` | 404 (fails closed) |

Production-host simulation, sent straight to the backend (`localhost:8001`) [observed]:
| Request | HTTP |
|---|---|
| `Host: billpe.ai`, page | 404 |
| `Host: billpe.ai`, zip | 404 |
| `Host: tribe-campus.emergent.host`, page | 404 |
| `Host: tribe-campus.emergent.host` + `X-Forwarded-Host: billpe.ai` | 404 |
| `Host: billpe.ai` + spoofed `X-Forwarded-Host: <public-preview>`, zip | 404 |
| `Host: localhost:8001` (no test flag) | 404 |
| `HEAD` with `Host: billpe.ai` | 404 |
| Body of a refused request vs an unknown route | identical: `{"detail":"Not Found"}` |
| `Host: billpe.ai`, `/api/v1/export` **without slash** | **307** (framework slash redirect; residual existence leak, see 0003a) |
| `Host: billpe.ai`, unknown path without slash | 404 |

Production today, still running the old code (status only, nothing downloaded) [observed]:
| Request | HTTP |
|---|---|
| `tribe-campus.emergent.host/api/v1/export/` | 200 |
| `billpe.ai/api/v1/export/` | 200 |

This stays exposed until the owner redeploys [reported].

## 4. Tests and harness
| Command (cwd `backend/`) | Exit | Result | Label |
|---|---|---|---|
| `pytest` (full suite) | 0 | 89 passed (was 55; +34 test cases) | [observed] |
| `pytest modules/platform_export` | 0 | 65 passed | [observed] |
| `python tests/harness/run.py --profile read-only --runs-dir ../docs/evidence/utility/U-01c/runs` | 0 | `run_20261203t084205z_c9643a.json` | [observed] |
| same with `--self-test-break-control` | 2 | `run_20261203t084207z_e23c95.json`, "harness self-test failed: control not detected" | [observed] |
| `--profile synthetic-write` | 0 | `run_20261203t084208z_9b783e.json` | [observed] |

Note: the three harness runs went through the in-process app, so they do not hit the guard. The route table and schema checks passed unchanged [observed].

## 5. After the owner redeploys (to be done by tester or owner)
1. `GET` on host `tribe-campus.emergent.host`, path `/api/v1/export/` → expect 404.
2. `GET` on host `billpe.ai`, path `/api/v1/export/files/tribe-skills-bundle.zip` → expect 404.
3. Both again with `X-Forwarded-Host: <public-preview>` → expect 404.
4. Preview page → still 200.
