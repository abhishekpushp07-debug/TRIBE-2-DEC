# Freeze · T12-P1

- **Baseline commit:** `393dd9db9ec836a6faae28404c0565ad06367a92`
- **Frozen:** 2026-12-04T07:46:21Z

## Owned files
- `backend/modules/identity/routes.py`
- `backend/modules/platform_api/*`
- `backend/tests/*`
- `docs/*`

## Dependencies
- (none)

## Shared contracts touched
- `CS-160 REQ-1..5: one client-build registry in code (platform ios/android/web, version, stage current/supported/deprecated/blocked, window end); read from x-tribe-app-version (+ optional x-tribe-platform)`
- deprecated: Deprecation + Sunset headers, served normally; blocked: state-changing calls 426 problem upgrade_required except sign-out and account security (end a device, sign out others, remove a method); reads served
- unknown or missing version: oldest supported build, today's flag behaviour (new flags off), counted by platform and coarse version bucket; old payload shapes: typed 4xx or 426, never 500, no partial write
- policy runs inside the existing BudgetMiddleware call (no server.py change); no new HTTP routes

## Acceptance checks
- `tests/test_t12_p1_builds.py`
- JRN-1 JRN-2

## Rulings
- (none)

```json freeze
{
 "baseline": "393dd9db9ec836a6faae28404c0565ad06367a92",
 "checks": [
  "tests/test_t12_p1_builds.py",
  "JRN-1 JRN-2"
 ],
 "contracts": [
  "CS-160 REQ-1..5: one client-build registry in code (platform ios/android/web, version, stage current/supported/deprecated/blocked, window end); read from x-tribe-app-version (+ optional x-tribe-platform)",
  "deprecated: Deprecation + Sunset headers, served normally; blocked: state-changing calls 426 problem upgrade_required except sign-out and account security (end a device, sign out others, remove a method); reads served",
  "unknown or missing version: oldest supported build, today's flag behaviour (new flags off), counted by platform and coarse version bucket; old payload shapes: typed 4xx or 426, never 500, no partial write",
  "policy runs inside the existing BudgetMiddleware call (no server.py change); no new HTTP routes"
 ],
 "created_utc": "2026-12-04T07:46:21Z",
 "depends": [],
 "owns": [
  "backend/modules/identity/routes.py",
  "backend/modules/platform_api/*",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T12-P1",
 "rulings": []
}
```
