# Freeze · T8-REQ29

- **Baseline commit:** `0832b4d34e3a777dcbf58c520c56615b0166713d`
- **Frozen:** 2026-12-03T14:04:38Z

## Owned files
- `backend/modules/identity/actor.py`
- `backend/modules/identity/tests/*`
- `backend/modules/platform_config/*`
- `backend/server.py`
- `backend/tests/*`
- `docs/*`

## Dependencies
- canonical environment detection (platform_flags.guard.environment)

## Shared contracts touched
- CORS policy (server.py CORS block)
- `identity Origin/CSRF check reads the same allowlist`

## Acceptance checks
- `never * with credentials`
- preview Expo web + React frontend + sign-in keep working
- `harness 0/2`

## Rulings
- (none)

```json freeze
{
 "baseline": "0832b4d34e3a777dcbf58c520c56615b0166713d",
 "checks": [
  "never * with credentials",
  "preview Expo web + React frontend + sign-in keep working",
  "harness 0/2"
 ],
 "contracts": [
  "CORS policy (server.py CORS block)",
  "identity Origin/CSRF check reads the same allowlist"
 ],
 "created_utc": "2026-12-03T14:04:38Z",
 "depends": [
  "canonical environment detection (platform_flags.guard.environment)"
 ],
 "owns": [
  "backend/modules/identity/actor.py",
  "backend/modules/identity/tests/*",
  "backend/modules/platform_config/*",
  "backend/server.py",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T8-REQ29",
 "rulings": []
}
```
