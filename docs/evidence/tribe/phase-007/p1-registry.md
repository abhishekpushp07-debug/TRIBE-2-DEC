# Tribe 7 P1 · Provider registry (CS-229, REQ-1..3, JRN-1) [observed 2026-12-03 UTC]

- **Registry:** `backend/modules/integrations/registry.py` is the one canonical provider registry. List it with `python -m modules.integrations.registry` (JSON).
- **Providers:** 8, plus the test-only `test.webhook`.
  - `emergent.email`, `emergent.push`, `google.signin`, `video`, `live`, `aitools.link`: planned.
  - `google.drive`: planned, `drive.file` only.
  - `aws.s3`: **blocked: needs owner account**.
- **Fields:** each entry has data sent/received, scopes and declared-minimum scopes, region, owner, status, kill-switch flag and custody notes.
  - Credentials are env var **names** only.
  - `aitools.link` has `settings.destination_url = ""`.
- **Kill switches:** 8 new flag keys, `integrations.*`, all defaulting off, plus the existing `aitools.link`. The flag registry is now version 3.
- **Refusing a bad registry on import (REQ-3):** checked by `tests/test_provider_registry.py`.
  - A scope outside the declared minimum, an empty or unknown kill switch, an unknown status, a blocked provider with no reason, or a duplicate key all refuse the import.
