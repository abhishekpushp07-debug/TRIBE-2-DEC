# Freeze · T10-P1

- **Baseline commit:** `daca910133fa03a25543ad4a787656524b489587`
- **Frozen:** 2026-12-04T05:32:10Z

## Owned files
- `backend/modules/identity/migrations.py`
- `backend/modules/platform_flags/cli.py`
- `backend/modules/platform_flags/registry.py`
- `backend/modules/platform_schema/*`
- `backend/server.py`
- `backend/tests/*`
- `docs/*`

## Dependencies
- (none)

## Shared contracts touched
- `schema_migrations ledger (one record per <module>.<NNNN>_<slug>), discovered from modules/<m>/migrations.py`
- schema_v (missing = 0) and one read adapter per identity collection
- `expand-only registry check; static no whole-document replacement test (exempt: identity/email_otp.py identity_otp)`
- Feature.requires_migrations + flags cli set_rule refuses ON while required migrations are not completed (off and emergency never blocked)
- platform.schema_runner flag (registry v6); one server.py startup hook: runner under a lease when the flag is on
- app-start indexes adopted as baseline ledger records, never rebuilt

## Acceptance checks
- `tests/test_t10_p1_*.py`
- `JRN-1 status/plan`
- JRN-2 refusals
- JRN-3 mixed versions (T9-C1 worktree on :8002 + current on :8001)
- JRN-4 flag gate
- identity, platform_flags, platform_release, C2, C3x suites + read-only harness

## Rulings
- (none)

```json freeze
{
 "baseline": "daca910133fa03a25543ad4a787656524b489587",
 "checks": [
  "tests/test_t10_p1_*.py",
  "JRN-1 status/plan",
  "JRN-2 refusals",
  "JRN-3 mixed versions (T9-C1 worktree on :8002 + current on :8001)",
  "JRN-4 flag gate",
  "identity, platform_flags, platform_release, C2, C3x suites + read-only harness"
 ],
 "contracts": [
  "schema_migrations ledger (one record per <module>.<NNNN>_<slug>), discovered from modules/<m>/migrations.py",
  "schema_v (missing = 0) and one read adapter per identity collection",
  "expand-only registry check; static no whole-document replacement test (exempt: identity/email_otp.py identity_otp)",
  "Feature.requires_migrations + flags cli set_rule refuses ON while required migrations are not completed (off and emergency never blocked)",
  "platform.schema_runner flag (registry v6); one server.py startup hook: runner under a lease when the flag is on",
  "app-start indexes adopted as baseline ledger records, never rebuilt"
 ],
 "created_utc": "2026-12-04T05:32:10Z",
 "depends": [],
 "owns": [
  "backend/modules/identity/migrations.py",
  "backend/modules/platform_flags/cli.py",
  "backend/modules/platform_flags/registry.py",
  "backend/modules/platform_schema/*",
  "backend/server.py",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T10-P1",
 "rulings": []
}
```
