# Freeze · T10-P3

- **Baseline commit:** `731cc872ae071dafb53f9ea7d8fef710baa25318`
- **Frozen:** 2026-12-04T05:56:09Z

## Owned files
- `backend/modules/identity/migrations.py`
- `backend/modules/platform_schema/*`
- `backend/tests/*`
- `docs/*`

## Dependencies
- (none)

## Shared contracts touched
- index migration: explain(executionStats) before, MongoDB online build, verify listed + no build in progress, explain after using the intended index
- `cancel/failure: drop any partial index, mark failed with cleanup recorded, queries stay on the previous plan`
- identity.0012 Devices list index on identity_sessions (account_id, revoked_at, last_used_at desc, _id desc); no code hints it (REQ-16)

## Acceptance checks
- `tests/test_t10_p3_index.py`
- `JRN-7 / Q-7 on 1,000 synthetic sessions`
- JRN-8 killOp mid-build, cleanup, rerun
- Devices p95 during build
- real target on preview
- regressions + harness

## Rulings
- (none)

```json freeze
{
 "baseline": "731cc872ae071dafb53f9ea7d8fef710baa25318",
 "checks": [
  "tests/test_t10_p3_index.py",
  "JRN-7 / Q-7 on 1,000 synthetic sessions",
  "JRN-8 killOp mid-build, cleanup, rerun",
  "Devices p95 during build",
  "real target on preview",
  "regressions + harness"
 ],
 "contracts": [
  "index migration: explain(executionStats) before, MongoDB online build, verify listed + no build in progress, explain after using the intended index",
  "cancel/failure: drop any partial index, mark failed with cleanup recorded, queries stay on the previous plan",
  "identity.0012 Devices list index on identity_sessions (account_id, revoked_at, last_used_at desc, _id desc); no code hints it (REQ-16)"
 ],
 "created_utc": "2026-12-04T05:56:09Z",
 "depends": [],
 "owns": [
  "backend/modules/identity/migrations.py",
  "backend/modules/platform_schema/*",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T10-P3",
 "rulings": []
}
```
