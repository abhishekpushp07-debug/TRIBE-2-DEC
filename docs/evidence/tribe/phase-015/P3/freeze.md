# Tribe 15 P3 · CS-219 freeze

Base: T15 P2 `7538420` (accepted by root).

## Scope
- REQ-43..REQ-45 and JRN-37..JRN-39.
- Paths: REQ-56/57 only:
  - `backend/modules/platform_contracts/`: the new `adapters.py`; `registry.py` (`old_versions`, `CONSUMER_CLASSES`, `BREADTH`); `gate.py` (the adapter checks); `exports.py` (a row's recorded `data_class`)
  - `backend/modules/platform_events/`: `relay.py`, `consumer.py`, `replay.py`, `restrictions.py`, `dlq.py` (adapting before validation, `schema_refused` with a diagnosis, and requeue once an adapter exists)
  - `backend/tests/`: the new `test_t15_p3_adapters.py` and `fixtures/adapters/identity_v0.json`
  - `docs/contracts/events.json`, which was regenerated
  - `docs/events/restricted-policy.md`
  - this evidence folder
- Not in scope: UI, routes, identity code and identity responses.

## Fixed
- `routes_digest` is `sha256:640c1631…787fed`. The API contract gate gives `[]`, and the event contract gate gives `[]`.
- The T14 order still holds: the restriction watermark comes first, then schema, then class.
- The bulk runs use the fake provider.
- Full runs used only the supported way (`backend/TESTING.md`), and preview is unpaused at the end.
