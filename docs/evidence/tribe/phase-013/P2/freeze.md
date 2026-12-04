# Tribe 13 P2 · CS-164 freeze (written before any edit)

Base: P1 `5bc6d67`, which was accepted under D-45. P2 is one commit.

## Scope (REQ-6..REQ-9, REQ-13; JRN-4, JRN-5, JRN-6, JRN-9 receipts; Q-2, Q-4; Q-1, Q-5 and Q-6 kept green)
- `backend/modules/platform_events/consumer.py` (new): the security-notice consumer.
  - Receipts go in `events_receipts`, with `_id = "<consumer>:<event_id>"` (unique).
  - The effect status is `applied`, `skipped` or `failed`, plus a reason code, the real-call `attempt` count and
    the in-progress states `claimed`, `sending` and `retry`.
  - Claim-before-send is a single compare-and-set from `claimed` to `sending`.
  - The main email is read at consume time and kept in memory only.
  - The notice is one plain English line and one Hindi line, sent through the existing provider via
    `integrations.client.call` with no retries.
  - On preview, non-test addresses are refused.
- `relay.py`: each outbox row gets `todo: [<consumers subscribed to its type>]`. The consumer pulls its name when
  its receipt is final.
- `worker.py`: after the relay pass, one consumer pass. It still only reads while nothing is to do.
- `migrations.py`: `events_receipts` gets a read adapter, plus two index migrations:
  - the outbox `todo` scan;
  - the receipts preview-send window.
- Tests: `tests/test_t13_p2_consumer.py`. `tests/test_t13_p1_outbox.py` gets the extra outbox key `todo`.
- Docs: the ordering and superseded-event policy at `docs/events/security-notice-policy.md`, and the evidence.

## Not touched
- Routes, UI, `frontend/` and `mobile/`. `identity/email_otp.py` and the provider are reused, not changed.
  `platform_probe/outbox.py` is not touched.
- P3 (task leases, operator CLI) is not started. The D-45 production gate stands: the flag stays off in production.

## Impact list
- Outbox rows written by P1 before this commit have no `todo`. They are never consumed, so the old preview test
  events send no mail.
- **The preview email quota (20 per hour) is shared with sign-in codes.** Live suites lock about 200 preview test
  accounts per run. So the consumer keeps its own preview budget of 5 real sends per rolling hour (lowered to 3 during the build, see results). Any notice past
  it is `skipped` with reason `preview_send_budget`, and never sent later.
