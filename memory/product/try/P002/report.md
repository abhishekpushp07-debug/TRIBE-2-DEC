# P002 close report: monorepo, contracts and errors, preview `/api` switch (2026-12-07)

Preview `/api` is now served by **NestJS 11** on `:8002` through the shim in `backend/server.py` (canonical `apps/shim/server.py`). Rollback is one command (`scripts/rollback-legacy.sh`, rehearsed 4 times at 0.87–0.99 s). Legacy data and code are untouched apart from `backend/server.py`. **No business tables.**

## Pockets
| Pocket | Status | Evidence |
|---|---|---|
| A scope | ✅ restated in `scope.md` (E3's P002 brief is the approval) | `scope.md` |
| B layout ADR (D-125) | ✅ | `layout-adr.md` |
| C workspace tooling | ✅ npm workspaces; Metro consumer proven (Expo SDK 58 Android export contains `@tribe/validators` + zod) | `evidence/metro-consumer.txt` |
| D strict TS, scoped lint | ✅ `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`), eslint 9 on engine folders only, `--max-warnings 0`. Legacy folders never touched. Formatting is lint-only (no Prettier dependency added). | `make verify` |
| E health | ✅ RED→GREEN; real `select 1`, 503 `DB_UNAVAILABLE` when down | `red-api-worker.log`, `green-unit.log` |
| F openapi 3.1 | ✅ one operation per path+method; test compares served Express routes with the document | same |
| G RFC 9457 | ✅ 404/400/413/415/429/503 problem+json with type, title, status, code, correlationId | same, `red/green-iter27-fixes.log` |
| H shared validators | ✅ `packages/validators` (zod 4) used by the API probe and bundled by Metro; same field paths in both | `red-validators.log`, `metro-consumer.txt` |
| I typed client + contract check | ✅ `packages/contracts/src/client.gen.ts` generated from `openapi.json`; `npm run contract:check` prints `[]`; planted drift fails and is named | `red/green-contracts.log` |
| J correlation + redaction | ✅ planted bearer, OTP code, email, phone (with and without +), card, UPI, cookie, media link: 0 hits in all logs. uvicorn's access log is off (it leaked queries: found by the tester, fixed). Correlation ids survive redaction. | `red/green-access-log.txt`, `red/green-correlation-redaction.log` |
| K config registry | ✅ one registry (`packages/policy/src/config.ts`) for API and worker; missing key names the key and exits 78 without printing values | `green-unit.log` |
| L worker | ✅ heartbeats; SIGTERM finishes a short job, releases a long one (queued, no lease); survives PostgreSQL dropping its connections | `red/green-pg-drop.log` |
| M graceful shutdown | ✅ in-flight finishes, new requests 503 `SHUTTING_DOWN` + Retry-After, exit 0 | `green-unit.log` |
| N rate limit | ✅ per IP and per actor (hash of Authorization), 429 + Retry-After, key map bounded (3,000 distinct IPs with a 500-key cap stay at ≤ 500 keys) | same; V-24, V-28 |
| O security headers | ✅ CORS allowlist (403 on refused preflight), `no-store` on every API response, 64 KB JSON ceiling, 415 for non-JSON bodies, shim caps any body at 1 MB | same; V-27 |
| P dependency approvals | ✅ 14 npm + 1 Python file in `deps/`; every npm pin exact (0 `^`/`~`) | `deps/` |
| Q preview wiring | ✅ shim bootstraps PostgreSQL, migrates, starts API + worker once (no duplicates on reload), supervises with backoff | `shim-side-port.txt`, `restart-tests.txt` |
| R rollback script | ✅ | `switch-rollback.txt` |
| S rehearsal | ✅ switch 1.25 s → rollback 0.99 s → switch 1.40 s (plus 3 tester rounds) | `switch-rollback.txt` |
| T `make verify` | ✅ typecheck, lint, 24 unit tests, migration up/up/down/up check, contract check; clean output | `make-verify-app.log` |
| U fresh clone | ✅ 24/24, `verify: OK`, 0 warnings, 25 s. P002 was not yet committed, so the "clone" is a copy of the tracked + new files; a real `git clone` of the commit also passes (`make-verify-git-clone.log`). | `make-verify-fresh-clone.log` |
| V speed baseline | ✅ measured; see Q-1101 | `speed-baseline.txt` |
| W converge | ✅ added: PostgreSQL connection-drop crash fix (found by restart test), 415, shim rewrite for latency | this file |
| X evidence pack | ✅ `evidence/` | |
| Y tester | ✅ iterations 27, 28, 29 (all JRN-1101..1112 pass through the preview URL) and a final check of the last fixes | `/app/test_reports/` |
| Z close | ✅ commit + STATUS | |

## Quality requirements (measured)
| Q | Must | Measured | Verdict |
|---|---|---|---|
| Q-1101 health p95, preview, 50 concurrent | ≤ 300 ms | warm 142–155 ms (1,000 samples); cold 310–348 ms; in-pod shim 49–51 ms, NestJS alone 32 ms | Pass warm, fail cold: V-26 |
| Q-1102 recovery | ≤ 30 s | backend restart: command 1.8 s + 15 ms (×3); kill -9 API child 1.2–2.0 s (×3); PostgreSQL stop 0.66–1.09 s (×3) | Pass |
| Q-1103 planted secrets in logs | 0 | 0 (unit scan + tester scans of 5 logs) | Pass |
| Q-1104 contract drift | 0 | `[]` | Pass |
| Q-1105 legacy safety | 0 | counts and digest identical (2 real, 26 tombstones, `6e3b993a38c88c80`); diff vs tag = `backend/server.py` only | Pass |
| Q-1106 rollback | ≤ 60 s | 0.87–0.99 s | Pass |

## Found and fixed during the phase (RED log kept for each)
1. An idle `pg` client error crashed the API and the worker when PostgreSQL stopped (`red-pg-drop.log`).
2. uvicorn's access log wrote queries with planted email/phone/signed-link to `backend.out.log` (tester iteration 27; `red-access-log.txt`).
3. A bare phone number in a path was logged; non-JSON bodies gave 400 instead of 415; the shim's 502 was replaced by the edge's HTML page (now 503 problem+json); tests terminated other databases' connections.
4. The 10–15 digit mask mangled correlation ids (tester iteration 29; `red-correlation-redaction.log`); duplicate `Date` headers; mid-response upstream failure handling.
5. The shim moved from FastAPI + httpx to plain ASGI + aiohttp: local p95 154 → 49 ms.

## Notes
- The validation probe is on in preview (V-22) and absent from `tsconfig.prod.json` output; with the flag set, the production build refuses to boot.
- The shim's upstream read timeout is 30 s; a future long-poll or streaming route needs it raised.
- Restoring legacy later: `bash scripts/rollback-legacy.sh` (or `git checkout legacy/tribe-21-final -- backend/server.py`).
