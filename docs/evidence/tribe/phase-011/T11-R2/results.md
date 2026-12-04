# T11-R2 · self-revoking replays + slow bodies: results (independent T11-A, iteration 31)

## Changes
1. **Replaying a self-revoking call (REQ-2):** `platform_api/idempotency.py` routes may give an `alias`, a digest of the presented credential. `identity/routes.py` `_credential_alias` uses the bearer, or the cookie plus its CSRF header.
   - **On claim:** before the handler runs, a pointer `(alias, route, key) → claim` is stored (24 h TTL, like the claim).
   - **When the actor no longer resolves:** only that pointer is consulted. Same fingerprint → `409 idempotency_in_progress` or the stored answer. Anything else → exactly as before (the route's 401). It never authorizes anything.
2. **Slow bodies (CS-159):** `budgets.py` reads the body under `BODY_DEADLINE = 5 s`, *before* taking a class slot. Past the deadline → `408 request_timeout` (canonical problem). The handler deadline is the class deadline minus the body time. Bodies that arrive in time behave as before.

## Results
| Check | Result |
|---|---|
| `tests/test_t11_r2_repairs.py` | 4 passed. Tribe 8–11 + probe suites: **156 passed** |
| `POST /auth/signout`, same key × 5 (3 concurrent) | `[200, 409, 409, 200, 200]`: 1 effect, 409s `idempotency_in_progress`, later replays identical. **Never 401.** Revoked token + new key → 401 |
| `DELETE /devices/{own current}`, same | `[200, 409, 409, 200, 200]`, 1 effect; new key → 401 |
| A vs B, same key | A live runs its own sign-out (no replay of B's). A's revoked token + B's key → 401, no replay |
| 64 slow-body sockets + 40 normal `/me` (in-process, `BODY_DEADLINE` 1 s for the test) | 40/40 served, **0 shed**, p95 2.3 ms. All 64 → `408 request_timeout`, released ≤ 0.83 s |
| Near-limit body (64 KiB − 200 B, sent in pieces) | 200 (reached the handler as before) |
| Live preview (`live_probe.json`, real sockets, 5 s) | sign-out × 5 → `[200, 409, 409, 200, 200]` (2 replayed). 64 slow sockets → all `408` at 5.0 s, while `/me` was 40/40 served, 0 shed, p95 46 ms |

The synthetic live accounts were deleted afterwards. The 21 preview `api_idempotency` receipts (P1–R2 probes and tests, 24 h TTL anyway) were cleared.
