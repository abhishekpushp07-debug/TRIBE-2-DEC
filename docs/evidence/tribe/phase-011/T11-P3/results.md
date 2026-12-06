# T11-P3 · CS-159 budgets + the trusted client IP: results

## Impact list (shared contract)
- **New:** `platform_api/budgets.py` (`BudgetMiddleware`, class registry, token buckets) and `platform_api/client_ip.py` (`TRUSTED_PROXIES = 1`, right-most hop).
- **`server.py`:** middleware order is CORS → budgets → idempotency → app, so a shed request claims no key and CORS headers stay on every answer.
- **`identity/routes.py`:** route classes. `priority`: `email/request`, `email/verify`, `google/exchange`, `session`, `refresh`, `signout`. `protected`: `me`, `devices*`, `methods*`. Everything else is `public`.
  - The lock is the operator CLI (Tribe 9), not HTTP.
  - `client_ip` now delegates to the shared function. **Behaviour change:** the first `X-Forwarded-For` entry is no longer trusted (the debt is closed).
- **`platform_probe/routes.py`:** `client_key` is the shared function (it was already right-most).
- **Budgets per process:**

  | Class | Body | Deadline | Cap | Actor rate / burst | Per-IP ceiling rate / burst |
  |---|---|---|---|---|---|
  | priority | 16 KiB | 10 s | 64 | 1/s / 30 | 100/s / 6000 |
  | protected | 64 KiB | 10 s | 64 | 20/s / 300 | 200/s / 12000 |
  | public | 64 KiB | 30 s | 128 | 20/s / 300 | 200/s / 12000 |

  - Each class has its own pool, so `priority`'s capacity is reserved.
  - An actor is the sha256 of its bearer token or access cookie; anonymous requests meet only the IP ceiling.
- **Every answer is the canonical problem:** `429 rate_limited`, `413 body_too_large`, `504 deadline_exceeded` and `503 overloaded`, with `Retry-After` on 429 and 503.
- **No route added:** `routes_digest` is unchanged.

## Results
| Check | Result |
|---|---|
| `tests/test_t11_p3_budgets.py` | 7 passed |
| Regression: T11 P1–P3, Tribe 8 (identity, one-404, no-oracle), Tribe 9, Tribe 10, platform_probe | **151 passed** |
| Harness (`--profile read-only`) | exit 0 |
| JRN-7 / Q-4 / Q-5 (protected cap 8 for the test, 16 slow reads at once) | 8 served, 8 shed `503` + `Retry-After: 1` within 0.2 ms max. **0 waiting beyond cap.** Meanwhile 20 session starts p95 **6.7 ms** (Must 500); sign-out 200; operator lock → that session 401 |
| JRN-8 | 4th call over budget → `429` + `Retry-After`; another actor on the same IP 200. 17 KiB body → `413`; a handler past its deadline → `504` |
| JRN-9 / Q-6 (300 actors, one IP, 5 calls each) | 1,500 / 1,500 served (**100%**). Only the actor over its own budget gets 429; its neighbour is 200 |
| JRN-10 (spoofed first hop, same real hop) | 21st code request → 429 (the real hop is counted). Naming another address first charges it nothing |
| Q-7 (`/auth/me`, 200 calls, bare app vs full stack, in-process) | p95 2.32 → 2.35 ms: **+0.03 ms** (Must 10) |
| Q-1 / Q-2 per mutation route (all 10 opted-in routes, 50 concurrent same-key + 1 repeat + a different body or path) | every route: 1 effect (**0 duplicates**), the repeat replayed, and **100%** `409 idempotency_conflict` |
| Live preview (`live_probe.json`) | `413 body_too_large`; 300 actors on one IP 300/300; one actor making 500 calls in bursts of 50 → 181 × `429 rate_limited` with `Retry-After: 1`, while its neighbour is 200; `/me` p95 46 ms through the ingress-less local port |

## Follow-up (after the phase-end full suite)
The first protected and public actor budgets (5/s, burst 60) refused the repo's own single-actor measurement probes: `e1_tests` T9-C flags-off sweep (144 calls) and the T10 protected p95 during backfill (400 calls). They were raised to 20/s, burst 300. Both probes pass, and `test_t11_p3_budgets.py` still passes 7/7 (Q-6 still 1,500/1,500). The live probe was re-run, and the 1,084 synthetic live accounts it and P1/P2 made were deleted afterwards.

## Observation for the owner (not changed, outside REQ-19)
`email_otp.MAX_PER_IP = 20` codes/h is an anonymous per-IP limit. Behind one campus NAT, more than 20 sign-ins an hour from that IP would be refused. REQ-15 is about authenticated actors, so this file was left alone; it needs a ruling if campus sign-in bursts are expected.
