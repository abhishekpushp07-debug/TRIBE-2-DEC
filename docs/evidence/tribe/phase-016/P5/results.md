# Tribe 16 P5 (CS-179): storage loss: results

Requirements REQ-78 and REQ-79; journey JRN-61; Q-8. Measurements: `measure.json` (breaker time runs 20x faster in
the tests through `breaker.clock`; the Q-8 tests use real time). No new route; no real storage writes (fake store
with injected faults: errors, timeouts, 20 s hangs).

## The breaker (`platform_storage/breaker.py`, one per process)
| State | Behaviour |
|---|---|
| closed | Calls pass; outcomes are recorded over a 10 s window. It trips when there are at least 10 calls and 50% or more failed. A failure is an error, a 5xx after one storage-key re-mint (P0: a stale key also answers 503), or a timeout (10 s around every call, so a 20 s hang counts at 10 s). A 4xx is the provider answering, so it is not an outage. |
| open | 15 s (+ up to 20% jitter). Every storage request (reserve, send, read grant, media) is refused by a budget gate before any pool slot or provider call: `503 storage_unavailable` with `Retry-After` = the time left open + uniform 1..10 s. Revoke still works (no provider needed). |
| probing | One health check: `/init` (Emergent), with a fresh storage key. If it fails, the breaker stays open for another period. |
| half_open | Admits 10% of requests at random, at most 5 per second. 5 successes close it; 1 failure reopens it (same episode). |
| closed, ramping | Over 30 s the admitted fraction rises linearly from 10% to 100%. Refused requests get the spread `Retry-After`. |

- **Override:** `ops breaker --open | --close | --auto --operator --reason` writes `storage_controls`
  `{_id: "breaker", forced}`, which each process reads at most every 2 s. It is audited (`breaker_forced`) and
  refuses `@`. Preview is left on `--auto`.
- **Status:** `ops status` shows `breaker` (state, `opened_at`, `closed_at`, `trips`, forced and by whom) and
  `alarm.breaker_open`. Each episode logs exactly one scrubbed warning on opening and one info line on clearing.
- **Sweeper:** the P3 sweeper needs no provider, so it keeps running while open (tested: a past-deadline
  reservation was abandoned while the breaker was open).
- **Fail-fast hook:** `platform_api.budgets.register_gate(prefix, fn)` is a sync, in-memory check that runs before
  any slot is taken. Storage registers `breaker.gate` for `/api/v1/storage/`.

## Measured
| Item | Result | Must |
|---|---|---|
| JRN-61 trip | provider errors: 9 failed reads tripped it (the window also held the upload's 1 success). Then grant, read and reserve were refused `503 storage_unavailable` with Retry-After 20, 22 and 27 s (spread), **0 provider calls**, `media` and `upload` pools **0**. Recovery passed `open -> probing -> half_open -> closed (ramp)`: 1 warning, 1 clear, `trips: 1` in `storage_controls` | |
| Q-8 all errors | `/auth/me` p95 1.63 ms before, 3.24 ms during (**+1.61 ms**); sign-in 9.1 ms; breaker open | +20 ms |
| Q-8 all timeouts | 1.94 ms -> 5.67 ms (**+3.73 ms**); sign-in 9.6 ms; breaker open | +20 ms |
| Q-8 20 s hangs | 1.60 ms -> 3.47 ms (**+1.87 ms**); sign-in 8.8 ms; breaker open after 0.96 s (each hang times out at 0.5 s in the test) | +20 ms |
| Recovery stampede | 40 clients, one read per second each (steady **40 provider calls/s**), then a 1.5 s outage, then recovery. Peak after recovery: **28 calls/s** in any 0.25 s window, rising as 0, 0, 0, 0, 8, 0, 0, 8, 0, 8, 16, 28. 0 calls during the outage | budget **1.5 x steady + 5 = 65 calls/s** |

**The recovery budget, documented:** after an outage the provider may see at most 1.5x its pre-outage steady rate,
plus 5 calls/s, from one process. Half-open admits at most 5 per second, the ramp then spreads readmission over 30 s,
and the spread `Retry-After` keeps the waiting clients from returning together. Measured peak: 0.7x steady.

## The text-only path
- `test_nothing_outside_storage_imports_storage`: no module outside `platform_storage` imports it. The one
  allowlisted exception is `platform_events/ops.py`, whose P3 reconcile alarm is CLI-only and never runs on a
  request or worker path. The router and the sweeper are wired in `server.py` only.
- `test_text_routes_never_touch_the_storage_client`: with a tripwire provider (any call fails the test) and the
  breaker open, `/auth/me` and `/auth/methods` return 200.
- The budget gate only runs for paths under `/api/v1/storage/`.

## Preview and gates
- Breaker on automatic: an audited `ops breaker --auto --operator E1`. Status (`preview_status.json`): `closed`, no
  trips, `alarm.breaker_open` false.
- `python -m modules.platform_api.contract check`: `"findings": []`. `python -m modules.platform_contracts.gate`:
  `"findings": []`. Direct access: `[]`.
- `routes_digest` is unchanged: `sha256:89f56c9ca8e2ba92e0cfcaec170c14e5a421ca7e8839db7cf33123e14b560ac4`.
- Harness `--profile read-only`: exit 0 (`docs/evidence/tribe/runs/run_20261204t235429z_47beda.json`).
- Hygiene: `clean: files_scanned=479 binary_skipped=200 hits=0`.
- Events `ops status`: `paused` all false, `scopes` `{}`, every alarm false. Open DLQ after the full suite: 0.
