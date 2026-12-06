# Freeze · T8-C3x

- **Baseline commit:** `5308a5f8b39f29b0eda255a016ad1bef88a201aa`
- **Frozen:** 2026-12-03T18:36:38Z

## Owned files
- `backend/modules/identity/routes.py`
- `backend/modules/platform_flags/guard.py`
- `backend/server.py`
- `backend/tests/*`
- `docs/*`

## Dependencies
- C2 handler api_not_here + problem_404 (T8-C2)
- Starlette Router.redirect_slashes; FastAPI get_request_handler parses the body before solve_dependencies (fastapi 0.110.1)
- `export no-slash redirect is its own route (platform_export/router.py export_no_slash, decision 0003)`

## Shared contracts touched
- shared: FlagRoute (platform_flags.guard) now runs the route's flag gates before the body is read, on routes that have a body; users: FlagRoute, CanaryRoute, IdentityRoute
- shared: flag gate marker flag_gate (require_flag sets it; identity any_sign_in_on marked)
- app router slash policy: FastAPI(redirect_slashes=False)
- `Approach (reason): slash = one constructor argument, lightest; ingress sends only /api/* to the backend, so non-/api paths are unreachable publicly, and the only intended redirect (export) is an explicit route. Body = a pre-check inside FlagRoute's existing wrapper, so every guarded route class inherits it with no per-route edits; only routes with a body field pay a second (cached) flag evaluation; flag-on routes still parse and validate as before (422 kept)`

## Acceptance checks
- JRN-14 all lines
- JRN-15 all lines
- Q-6 strict = 0 incl. trailing-slash and malformed-JSON variants
- routes_digest unchanged
- targeted: platform_flags, platform_release, platform_export, integrations, identity, platform_probe, C2 tests
- live JRN-12..15

## Rulings
- `memory/web/iteration_1.md` · E3 · 2026-12-03T18:43:07Z · web agent commit fd408ac (8w evidence hygiene) landed mid-pocket; not part of T8-C3x

```json freeze
{
 "baseline": "5308a5f8b39f29b0eda255a016ad1bef88a201aa",
 "checks": [
  "JRN-14 all lines",
  "JRN-15 all lines",
  "Q-6 strict = 0 incl. trailing-slash and malformed-JSON variants",
  "routes_digest unchanged",
  "targeted: platform_flags, platform_release, platform_export, integrations, identity, platform_probe, C2 tests",
  "live JRN-12..15"
 ],
 "contracts": [
  "shared: FlagRoute (platform_flags.guard) now runs the route's flag gates before the body is read, on routes that have a body; users: FlagRoute, CanaryRoute, IdentityRoute",
  "shared: flag gate marker flag_gate (require_flag sets it; identity any_sign_in_on marked)",
  "app router slash policy: FastAPI(redirect_slashes=False)",
  "Approach (reason): slash = one constructor argument, lightest; ingress sends only /api/* to the backend, so non-/api paths are unreachable publicly, and the only intended redirect (export) is an explicit route. Body = a pre-check inside FlagRoute's existing wrapper, so every guarded route class inherits it with no per-route edits; only routes with a body field pay a second (cached) flag evaluation; flag-on routes still parse and validate as before (422 kept)"
 ],
 "created_utc": "2026-12-03T18:36:38Z",
 "depends": [
  "C2 handler api_not_here + problem_404 (T8-C2)",
  "Starlette Router.redirect_slashes; FastAPI get_request_handler parses the body before solve_dependencies (fastapi 0.110.1)",
  "export no-slash redirect is its own route (platform_export/router.py export_no_slash, decision 0003)"
 ],
 "owns": [
  "backend/modules/identity/routes.py",
  "backend/modules/platform_flags/guard.py",
  "backend/server.py",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T8-C3x",
 "rulings": [
  {
   "at": "2026-12-03T18:43:07Z",
   "by": "E3",
   "file": "memory/web/iteration_1.md",
   "reason": "web agent commit fd408ac (8w evidence hygiene) landed mid-pocket; not part of T8-C3x"
  }
 ]
}
```
