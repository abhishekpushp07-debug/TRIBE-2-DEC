# Freeze · T9-P1

- **Baseline commit:** `7b7996155b43744d3a7893e45fad5cb484508aa8`
- **Frozen:** 2026-12-03T22:06:18Z

## Owned files
- `backend/modules/identity/*`
- `backend/modules/platform_flags/registry.py`
- `backend/tests/*`
- `docs/*`

## Dependencies
- sessions.revoke_family (Tribe 8 revocation path)
- require_flag + FlagRoute body pre-check (T8-C3x)
- C2 canonical problem_404

## Shared contracts touched
- `new API: GET /api/v1/auth/devices, PATCH|DELETE /api/v1/auth/devices/{session_id}, POST /api/v1/auth/devices/signout-others (flag identity.devices)`
- flags registry v5: identity.devices, identity.backup_email (preview rule on, production off)
- identity_sessions gains an optional label field (additive)

## Acceptance checks
- JRN-2..JRN-7
- Q-2 p95 < 300 ms
- Q-4 = 0
- Q-6 probe = 0 incl. new routes
- saved checks

## Rulings
- (none)

```json freeze
{
 "baseline": "7b7996155b43744d3a7893e45fad5cb484508aa8",
 "checks": [
  "JRN-2..JRN-7",
  "Q-2 p95 < 300 ms",
  "Q-4 = 0",
  "Q-6 probe = 0 incl. new routes",
  "saved checks"
 ],
 "contracts": [
  "new API: GET /api/v1/auth/devices, PATCH|DELETE /api/v1/auth/devices/{session_id}, POST /api/v1/auth/devices/signout-others (flag identity.devices)",
  "flags registry v5: identity.devices, identity.backup_email (preview rule on, production off)",
  "identity_sessions gains an optional label field (additive)"
 ],
 "created_utc": "2026-12-03T22:06:18Z",
 "depends": [
  "sessions.revoke_family (Tribe 8 revocation path)",
  "require_flag + FlagRoute body pre-check (T8-C3x)",
  "C2 canonical problem_404"
 ],
 "owns": [
  "backend/modules/identity/*",
  "backend/modules/platform_flags/registry.py",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T9-P1",
 "rulings": []
}
```
