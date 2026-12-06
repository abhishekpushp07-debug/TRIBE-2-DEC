# Tribe 15 P1 · CS-217 freeze

Base: T14-C1 (`288fa05`, Released), then T14-R1 `0bdfb0d` (D-51).

## Scope
- REQ-34..REQ-38 and JRN-30..JRN-33.
- Paths: REQ-56/57 only:
  - `backend/modules/platform_contracts/` (new)
  - the relay validation hook and the DLQ requeue refusal in `platform_events/`
  - the CI contract gate (`platform_api/contract.py` runs the event gate)
  - `backend/tests/`
  - `docs/`
- Not in scope: UI, routes, identity responses and identity code.

## Fixed
- `routes_digest` is `sha256:640c1631ad46403a5286fa2ad18d12454fca8f30c339d104c1f35fe4b6787fed`.
- The contract check has 0 findings.
- The four `identity.*` events keep their shape exactly: `event_id`, `type`, `entity_id`, `rev`, `at`, with `v`
  optional (missing means 1, T14 REQ-18).
- Every T13/T14 delivery rule is kept, and so are the T13/T14 Q values.
- Bulk runs use the fake provider.
- An idle worker makes 0 writes, and preview is unpaused at the end.
- Full runs only the supported way, as in `backend/TESTING.md`.
