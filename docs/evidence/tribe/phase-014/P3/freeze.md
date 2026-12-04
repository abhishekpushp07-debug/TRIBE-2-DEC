# Tribe 14 P3 · CS-168 freeze

Base: T14 P2 `f4acaa0`, accepted under D-50.

## Scope
- REQ-27..REQ-31 and JRN-24..JRN-29.
- The D-50 condition: the worker pool must be bounded and configurable, with a documented connection budget, kept
  separate from the request pools. Sign-in p95 must be unaffected, and Q-3 must still meet its Must at the default.
- Paths: REQ-32/33 only:
  - `backend/modules/platform_events/`
  - tests under `backend/tests/`
  - `docs/events/`
  - this evidence folder
- Not in scope: UI, routes, identity responses and `modules/platform_probe/outbox.py`.

## Fixed (unchanged by P3)
- `routes_digest` is `sha256:640c1631ad46403a5286fa2ad18d12454fca8f30c339d104c1f35fe4b6787fed`, and the contract
  check has 0 findings.
- Every P1/P2 delivery rule is kept:
  - claim-before-send;
  - an ambiguous result becomes `outcome_unknown` and is never resent;
  - restriction, schema and final-receipt checks;
  - dead-letter, backoff and alarm rules;
  - the D-46 budget, on preview only.
- The T13 whole-kind pause keeps working.
- An idle worker makes 0 writes.
- Every shared-pause test resumes in `finally` (the D-49 lock). This pocket's scoped-pause tests use per-test
  databases only.
- Bulk runs use the fake provider.
