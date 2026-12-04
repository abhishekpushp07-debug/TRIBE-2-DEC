# Freeze · T11-R2

- **Baseline commit:** `22fdee7844f2fae155bec35122630d73b5f72f1a`
- **Frozen:** 2026-12-04T07:27:28Z

## Owned files
- `backend/modules/identity/routes.py`
- `backend/modules/platform_api/*`
- `backend/tests/*`
- `docs/*`

## Dependencies
- (none)

## Shared contracts touched
- REQ-2 repair: a self-revoking call (signout, end own current device) replays its stored receipt: at claim time a pointer keyed by the presented credential's digest (bearer, or cookie + CSRF header) + route + key is stored; when the actor no longer resolves, only that pointer can find a receipt with the same fingerprint (409 in progress or the stored answer); it authorizes nothing; otherwise unchanged (401)
- CS-159 repair: the body is read under its own deadline (BODY_DEADLINE 5 s) before a class slot is taken; past it 408 request_timeout (canonical); the handler deadline is what is left of the class deadline

## Acceptance checks
- `tests/test_t11_r2_repairs.py`
- Tribe 8-11 suites

## Rulings
- (none)

```json freeze
{
 "baseline": "22fdee7844f2fae155bec35122630d73b5f72f1a",
 "checks": [
  "tests/test_t11_r2_repairs.py",
  "Tribe 8-11 suites"
 ],
 "contracts": [
  "REQ-2 repair: a self-revoking call (signout, end own current device) replays its stored receipt: at claim time a pointer keyed by the presented credential's digest (bearer, or cookie + CSRF header) + route + key is stored; when the actor no longer resolves, only that pointer can find a receipt with the same fingerprint (409 in progress or the stored answer); it authorizes nothing; otherwise unchanged (401)",
  "CS-159 repair: the body is read under its own deadline (BODY_DEADLINE 5 s) before a class slot is taken; past it 408 request_timeout (canonical); the handler deadline is what is left of the class deadline"
 ],
 "created_utc": "2026-12-04T07:27:28Z",
 "depends": [],
 "owns": [
  "backend/modules/identity/routes.py",
  "backend/modules/platform_api/*",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T11-R2",
 "rulings": []
}
```
