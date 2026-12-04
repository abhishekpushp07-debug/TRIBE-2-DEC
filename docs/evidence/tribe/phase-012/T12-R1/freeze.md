# Freeze · T12-R1

- **Baseline commit:** `7a55ddddf2263e67376f077ab01c6644d26e1fe3`
- **Frozen:** 2026-12-04T08:18:16Z

## Owned files
- `backend/server.py`
- `backend/tests/*`
- `docs/*`

## Dependencies
- (none)

## Shared contracts touched
- CORS exposes exactly Retry-After, Idempotent-Replayed, Deprecation, Sunset to allowed cross-origin clients; origins, credentials, methods and headers unchanged; a foreign origin still gets no ACAO

## Acceptance checks
- `tests/test_req29_cors.py`
- `tests/test_t8c2_one_404.py`

## Rulings
- (none)

```json freeze
{
 "baseline": "7a55ddddf2263e67376f077ab01c6644d26e1fe3",
 "checks": [
  "tests/test_req29_cors.py",
  "tests/test_t8c2_one_404.py"
 ],
 "contracts": [
  "CORS exposes exactly Retry-After, Idempotent-Replayed, Deprecation, Sunset to allowed cross-origin clients; origins, credentials, methods and headers unchanged; a foreign origin still gets no ACAO"
 ],
 "created_utc": "2026-12-04T08:18:16Z",
 "depends": [],
 "owns": [
  "backend/server.py",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T12-R1",
 "rulings": []
}
```
