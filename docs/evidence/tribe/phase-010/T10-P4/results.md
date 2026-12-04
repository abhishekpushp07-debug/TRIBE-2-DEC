# Results · T10-P4 · CS-154 enum registry, additive API, differential reads

## Impact list
- New `platform_schema/enums.py`: one registry of 5 canonical enums (`security_state`, `age_state`, `provider`, `device`, `token_kind`). Each has its values, the meaning an unknown value is read as (the most restrictive one), and the values writers may store. `read` logs the field and the value name only (sanitised, ≤ 32 characters). `check` refuses a value outside the registry.
- Identity readers, through `enums.read`:
  - `security.is_locked` and `show`: unknown = locked;
  - `accounts.Account.from_mongo` and `actor`: unknown age = `AGE_UNCONFIRMED` (18+ not confirmed);
  - `devices.entry`: unknown device = "unknown";
  - `accounts.list_methods`: unknown provider = "unknown";
  - `sessions.start_session` and `accounts.resolve_or_create`: an unknown provider, on the ticket or on the stored identity, can't sign in (400, the same expired-ticket message, never a 500).
  - Token kind: an unknown kind is never accepted, because lookups match `kind` exactly.
- Identity writers, through `enums.check`: provider and `age_state` on account create, `security_state` on lock and unlock, `device` on session issue, token `kind` on token pairs.
- `backend/tests/test_t10_p4_enums.py`; `docs/evidence/tribe/phase-010/tools/compat.py`.

## Measured
| check | result |
|---|---|
| `tests/test_t10_p4_enums.py` | 8 passed |
| **Q-5 / JRN-9** (one fixture per enum, through product functions on real Mongo) | **5/5 = 100% read restrictively**: `security_state` SUSPENDED_V2 → locked, both for an existing session (`authenticate` None) and at sign-in (403 `locked`); `age_state` TEEN_VERIFIED → AGE_UNCONFIRMED; `provider` carrier_pigeon → ticket and stored identity both refused (400), method shows "unknown"; `device` hologram → "unknown"; token `kind` magic → refused. Each unknown value is logged as `field=… value=…` and no log line contains an email |
| REQ-19 writers | `check` refuses an unknown value for each of the 5 enums. Every writable value has a meaning |
| **JRN-10** OpenAPI against T9-C1 (`compat.json`) | **0 breaking**, additive. 18 paths old and new, identical (this phase adds no routes) |
| JRN-10 differential reads, T9-C1 readers vs current, direct and after `mongodump` → `mongorestore` (6 fixtures; both exits 0) | 8 values identical. 2 read more strictly in the new binary (`acc_T10P4UK`: locked False → True; age TEEN_VERIFIED → AGE_UNCONFIRMED). 0 read looser. Restored data reads exactly like the direct fixtures |
| JRN-3 again (`mixed.json`) | T9-C1 + current: 102 steps, 0 errors, 0 lost fields |
| Regressions (`/tmp/t10/p4`) | harness read-only exit 0; identity 37; flags 41; release 47; C2 and C3x 26; T9 25; T10 32 — all passed |

## Notes
- The T9-C1 binary reads an unknown `security_state` as not locked; the new one reads it as locked (measured above). That is why REQ-19 matters: writers can never store such a value, so the older binary never meets one.
- Fixture collections `t10_p4_fixture` and `t10_p4_restored` were dropped and the dump directory removed (`cleanup`).
