# Freeze · T6

- **Baseline commit:** `9c18c717d461236198bc945ef9f151f6dddfa8a4`
- **Frozen:** 2026-12-03T11:15:14Z

## Owned files
- `backend/modules/platform_flags/*`
- `backend/modules/platform_probe/tests/*`
- `backend/modules/platform_release/*`
- `backend/server.py`
- `backend/tests/*`
- `docs/decisions/*`
- `docs/evidence/release/*`
- `docs/evidence/tribe/phase-006/*`
- `mobile/src/flags/*`

## Dependencies
- Tribe 5 flags (platform_flags, CLI, guard)
- `Tribe 2 harness (tests/harness)`
- D-26 in-process lease-fenced jobs

## Shared contracts touched
- `GET /api/v1/release (new, in schema)`
- `GET /api/v1/flags (unchanged shape; registry_version 2)`

## Acceptance checks
- `harness read-only 0 / break-control 2`
- backend pytest x10 parallel
- freeze check T6
- compat check vs previous candidate
- canary halt <=120 s x3
- rollback rehearsal
- close-out preview Released

## Rulings
- (none)

```json freeze
{
 "baseline": "9c18c717d461236198bc945ef9f151f6dddfa8a4",
 "checks": [
  "harness read-only 0 / break-control 2",
  "backend pytest x10 parallel",
  "freeze check T6",
  "compat check vs previous candidate",
  "canary halt <=120 s x3",
  "rollback rehearsal",
  "close-out preview Released"
 ],
 "contracts": [
  "GET /api/v1/release (new, in schema)",
  "GET /api/v1/flags (unchanged shape; registry_version 2)"
 ],
 "created_utc": "2026-12-03T11:15:14Z",
 "depends": [
  "Tribe 5 flags (platform_flags, CLI, guard)",
  "Tribe 2 harness (tests/harness)",
  "D-26 in-process lease-fenced jobs"
 ],
 "owns": [
  "backend/modules/platform_flags/*",
  "backend/modules/platform_probe/tests/*",
  "backend/modules/platform_release/*",
  "backend/server.py",
  "backend/tests/*",
  "docs/decisions/*",
  "docs/evidence/release/*",
  "docs/evidence/tribe/phase-006/*",
  "mobile/src/flags/*"
 ],
 "pocket": "T6",
 "rulings": []
}
```
