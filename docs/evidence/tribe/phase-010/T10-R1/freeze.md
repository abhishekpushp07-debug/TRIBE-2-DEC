# Freeze · T10-R1

- **Baseline commit:** `d655c0a0b0ef59cd018862f3dd0b4ae0342cb0b6`
- **Frozen:** 2026-12-04T06:23:35Z

## Owned files
- `backend/modules/platform_schema/*`
- `backend/tests/*`
- `docs/*`

## Dependencies
- (none)

## Shared contracts touched
- rerun ID: a new fenced attempt on a completed backfill, previous attempt kept in history, only documents below target
- runner catch-up: a completed backfill with any document below target is reopened and run (window + health pause throttle)
- contract zero-usage proof adds 0 documents below the collection's current schema_v
- cli --budget-ms 0 honoured (is not None)

## Acceptance checks
- `tests/test_t10_r1_rerun.py`
- preview identity_accounts 0 below v1
- `T10 + identity + flags + release + C2/C3x + T9 suites + harness`

## Rulings
- (none)

```json freeze
{
 "baseline": "d655c0a0b0ef59cd018862f3dd0b4ae0342cb0b6",
 "checks": [
  "tests/test_t10_r1_rerun.py",
  "preview identity_accounts 0 below v1",
  "T10 + identity + flags + release + C2/C3x + T9 suites + harness"
 ],
 "contracts": [
  "rerun ID: a new fenced attempt on a completed backfill, previous attempt kept in history, only documents below target",
  "runner catch-up: a completed backfill with any document below target is reopened and run (window + health pause throttle)",
  "contract zero-usage proof adds 0 documents below the collection's current schema_v",
  "cli --budget-ms 0 honoured (is not None)"
 ],
 "created_utc": "2026-12-04T06:23:35Z",
 "depends": [],
 "owns": [
  "backend/modules/platform_schema/*",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T10-R1",
 "rulings": []
}
```
