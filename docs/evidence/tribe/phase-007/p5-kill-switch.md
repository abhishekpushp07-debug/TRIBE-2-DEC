# Tribe 7 P5 · Kill switch and custody report (CS-234, REQ-11/REQ-12, JRN-7) [observed 2026-12-03 UTC]

- **Commands:** `python -m modules.integrations.ops disable|enable --provider KEY --operator --reason`.
  - `disable` is a Tribe 5 emergency-off on the provider's kill-switch flag, so it is audited, global, and takes effect within about 2 s.
  - `enable` clears it.
- **While disabled** (`tests/test_kill_switch.py`):
  - The webhook answers **404** and changes nothing (the record's `seq` stays 1).
  - `GET /api/v1/integrations/refs/test.webhook/R9` reads `{"status":"unavailable"}` instead of the provider's data.
  - `/status` shows `disabled`.
  - `client.call` gives the fallback, with **0 upstream calls**.
  - An audit entry `emergency-off` is written by the operator.
  - After `enable`, the webhook answers 200 again.
- **Custody report:** `python -m modules.integrations.ops custody --provider KEY [--out FILE]` gives:
  - the kill-switch state;
  - stored references (collection and count per provider);
  - credentials to revoke (**env names, with set or not set, never values**);
  - data to delete, account owner, region, and the data sent and received.
  - The test generates a secret and asserts it never appears in the report.
- **Preview:** the run on `test.webhook` is in `p5-custody-preview.json`. It shows 0 stored references, no credential set and no emergency.
