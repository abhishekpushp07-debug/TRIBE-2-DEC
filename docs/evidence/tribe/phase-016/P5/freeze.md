# Tribe 16 P5 (CS-179): freeze: what changed

Scope: REQ-78, REQ-79, JRN-61, Q-8. No new route; no UI.

## `backend/modules/platform_storage/`
- New `breaker.py`:
  - `Breaker` (closed / open / probing / half_open / ramp), `BREAKER` (one per process);
  - `call` (each provider call: refused while open, bounded by `CALL_TIMEOUT_S`, outcome recorded);
  - `gate` (the budget gate);
  - `force` (operator override, audited).
- `provider.py`:
  - `Emergent`: a 503 re-mints the storage key and retries once before it counts; `health()` is `/init`.
  - `Fake`: fault modes (`error`, `timeout`, `hang`), `health_ok`, and `calls` (the time of every put and get).
- `uploads.py`, `reads.py`: provider calls go through `breaker.call`. An open breaker mid-send stops retrying and
  answers `503 storage_unavailable` with the spread `Retry-After`.
- `routes.py`: `budgets.register_gate("/api/v1/storage/", breaker.gate)`.
- `ops.py`: `status` gains `breaker` and `alarm.breaker_open`; new `breaker --open | --close | --auto`.

## Outside the module
- `platform_api/budgets.py`: `register_gate`, checked after the rate buckets and before any pool slot.

## Tests
- New `tests/test_t16_p5_breaker.py` (8 tests).
- `tests/test_t16_p1_uploads.py`: the shared `stor` fixture resets the breaker before and after each test.
