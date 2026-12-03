# Freeze · T8-C2

- **Baseline commit:** `1e99a3ebcf41b1d4c9c2ea4e0ce387026b7984ef`
- **Frozen:** 2026-12-03T18:11:44Z

## Owned files
- `backend/server.py`
- `backend/tests/*`
- `docs/*`

## Dependencies
- canonical problem 404 (platform_flags.guard.problem_404)
- FastAPI default http_exception_handler (fastapi.exception_handlers)

## Shared contracts touched
- `API error shape under /api: unknown path, wrong method (405) and plain handler 404 become the canonical RFC 9457 404 (D-33)`
- harness check api.unknown_route_denied asserts that shape

## Acceptance checks
- JRN-12 all lines
- JRN-13 all lines
- Q-6 = 0 differences
- routes_digest unchanged (sha256:e598e791...)
- harness read-only exit 0
- `targeted suites: platform_flags, platform_release, integrations, identity, platform_export, platform_probe, backend/tests`

## Rulings
- (none)

```json freeze
{
 "baseline": "1e99a3ebcf41b1d4c9c2ea4e0ce387026b7984ef",
 "checks": [
  "JRN-12 all lines",
  "JRN-13 all lines",
  "Q-6 = 0 differences",
  "routes_digest unchanged (sha256:e598e791...)",
  "harness read-only exit 0",
  "targeted suites: platform_flags, platform_release, integrations, identity, platform_export, platform_probe, backend/tests"
 ],
 "contracts": [
  "API error shape under /api: unknown path, wrong method (405) and plain handler 404 become the canonical RFC 9457 404 (D-33)",
  "harness check api.unknown_route_denied asserts that shape"
 ],
 "created_utc": "2026-12-03T18:11:44Z",
 "depends": [
  "canonical problem 404 (platform_flags.guard.problem_404)",
  "FastAPI default http_exception_handler (fastapi.exception_handlers)"
 ],
 "owns": [
  "backend/server.py",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T8-C2",
 "rulings": []
}
```
