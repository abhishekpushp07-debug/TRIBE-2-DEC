# Freeze · T10-P2

- **Baseline commit:** `5de6aab257d32b45f3379411d408029c69dad6ca`
- **Frozen:** 2026-12-04T05:42:21Z

## Owned files
- `backend/modules/identity/accounts.py`
- `backend/modules/identity/migrations.py`
- `backend/modules/identity/security.py`
- `backend/modules/platform_schema/*`
- `backend/tests/*`
- `docs/*`

## Dependencies
- (none)

## Shared contracts touched
- backfill: _id keyset windows (default 500), conditional on schema_v < target, pipeline-computed from the current document
- `fenced checkpoint + counts per window; pause at window boundary; resume from checkpoint; auto-pause on probe latency (replication lag n/a on standalone)`
- identity_accounts v1: explicit security_state, security_version, identities_version, schema_v; new accounts written in v1; read adapter lifts v0

## Acceptance checks
- `tests/test_t10_p2_backfill.py`
- `JRN-5 / Q-3 (200k synthetic, 3 interrupted runs vs uninterrupted, kill -9 restart)`
- JRN-6 health pause
- `Q-2 p95 /me and Devices before vs during`
- JRN-3 mixed versions after the writer change
- identity, flags, release, C2, C3x, T9 suites + harness

## Rulings
- (none)

```json freeze
{
 "baseline": "5de6aab257d32b45f3379411d408029c69dad6ca",
 "checks": [
  "tests/test_t10_p2_backfill.py",
  "JRN-5 / Q-3 (200k synthetic, 3 interrupted runs vs uninterrupted, kill -9 restart)",
  "JRN-6 health pause",
  "Q-2 p95 /me and Devices before vs during",
  "JRN-3 mixed versions after the writer change",
  "identity, flags, release, C2, C3x, T9 suites + harness"
 ],
 "contracts": [
  "backfill: _id keyset windows (default 500), conditional on schema_v < target, pipeline-computed from the current document",
  "fenced checkpoint + counts per window; pause at window boundary; resume from checkpoint; auto-pause on probe latency (replication lag n/a on standalone)",
  "identity_accounts v1: explicit security_state, security_version, identities_version, schema_v; new accounts written in v1; read adapter lifts v0"
 ],
 "created_utc": "2026-12-04T05:42:21Z",
 "depends": [],
 "owns": [
  "backend/modules/identity/accounts.py",
  "backend/modules/identity/migrations.py",
  "backend/modules/identity/security.py",
  "backend/modules/platform_schema/*",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T10-P2",
 "rulings": []
}
```
