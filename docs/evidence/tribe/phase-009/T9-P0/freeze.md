# Freeze · T9-P0

- **Baseline commit:** `91ca73c9ef9a21b44975d404974a43c063ee4505`
- **Frozen:** 2026-12-03T22:03:12Z

## Owned files
- `backend/modules/identity/*`
- `backend/tests/*`
- `docs/*`

## Dependencies
- platform_config.origins.is_allowed (REQ-29 allowlist)

## Shared contracts touched
- `POST /api/v1/auth/refresh, web cookie transport: Origin must be present and allowlisted; X-CSRF-Token checked when sent, not required (the reloaded page no longer has it); response sets new HTTP-only cookies and a fresh csrf_token`
- `Approach (reason): after a reload the CSRF token (memory only) and the 15-min access cookie are gone, so /me is 401 and the old CSRF-required refresh can't be reached. Refresh is protected instead by (1) a required, allowlisted Origin, (2) the custom x-tribe-transport header (cross-origin => CORS preflight, refused for non-allowlisted origins), (3) SameSite=Lax HTTP-only cookies. A JS-readable CSRF cookie was rejected: it can't be read across the web/API domains or outside Path=/api`

## Acceptance checks
- JRN-1 API lines
- identity suite
- harness read-only

## Rulings
- (none)

```json freeze
{
 "baseline": "91ca73c9ef9a21b44975d404974a43c063ee4505",
 "checks": [
  "JRN-1 API lines",
  "identity suite",
  "harness read-only"
 ],
 "contracts": [
  "POST /api/v1/auth/refresh, web cookie transport: Origin must be present and allowlisted; X-CSRF-Token checked when sent, not required (the reloaded page no longer has it); response sets new HTTP-only cookies and a fresh csrf_token",
  "Approach (reason): after a reload the CSRF token (memory only) and the 15-min access cookie are gone, so /me is 401 and the old CSRF-required refresh can't be reached. Refresh is protected instead by (1) a required, allowlisted Origin, (2) the custom x-tribe-transport header (cross-origin => CORS preflight, refused for non-allowlisted origins), (3) SameSite=Lax HTTP-only cookies. A JS-readable CSRF cookie was rejected: it can't be read across the web/API domains or outside Path=/api"
 ],
 "created_utc": "2026-12-03T22:03:12Z",
 "depends": [
  "platform_config.origins.is_allowed (REQ-29 allowlist)"
 ],
 "owns": [
  "backend/modules/identity/*",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T9-P0",
 "rulings": []
}
```
