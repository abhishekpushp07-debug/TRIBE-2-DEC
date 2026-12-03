# Tribe 7 P2 · Verified webhooks (CS-230, REQ-4..6, JRN-2/JRN-3, Q-2) [observed 2026-12-03 UTC]

- **Route:** `POST /api/v1/integrations/webhooks/{provider}`, hidden and declared in `added_routes.py`.
  - Each webhook provider gets its own route, built with Tribe 6's measuring `CanaryRoute`.
  - Its guard, `require_provider`, evaluates the kill switch in the server's own context.
  - Unknown providers get a 404.
- **Order of checks (REQ-4):** provider usable (404) → signature (401) → freshness ±300 s (401) → event shape (400) → apply.
  - Apply is a single-document atomic write: the state moves only to a higher `seq`, and only for an unseen event ID.
  - The same write pushes `test.webhook.state_changed` to the record's embedded outbox.
- **Refusals change nothing (REQ-5, JRN-3):**
  - bad signature → 401;
  - a different secret → 401;
  - missing headers → 401;
  - timestamp 10 minutes old → 401;
  - a body that doesn't match its signature → 401;
  - unknown provider → 404;
  - kill switch off → 404.

  Each refusal leaves 0 records.
- **JRN-2:** a newer event is applied; the same event again is ignored; an older event is ignored. Final state `closed` at `seq` 2, with one outbox event.
- **Q-2 (`q2-webhooks.json`):** 500 deliveries, 25 at a time over ASGI: 300 unique events across 50 records, plus 200 replays, shuffled.
  - **0 double-applied, 0 backwards, 0 wrong final states.**
  - 122 events were applied; the reordered older ones were ignored by design.
- **Secrets:** the test secret is generated inside the test (`secrets.token_hex(32)`). No real vendor and no key.
- **Preview:** `test.webhook` has no secret and its kill switch is off, so preview answers 404. `/status` shows every provider disabled, and `aws.s3` blocked.
