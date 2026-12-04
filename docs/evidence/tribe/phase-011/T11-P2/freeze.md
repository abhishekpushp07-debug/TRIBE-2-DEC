# Freeze · T11-P2

- **Baseline commit:** `f7adf86cac1456d018322a88cf9ad9a53c1b86c5`
- **Frozen:** 2026-12-04T06:54:10Z

## Owned files
- `backend/modules/identity/devices.py`
- `backend/modules/identity/routes.py`
- `backend/modules/platform_api/*`
- `backend/tests/*`
- `docs/*`

## Dependencies
- (none)

## Shared contracts touched
- `CS-158 REQ-7..11: one cursor codec: opaque HMAC-signed token (version, route, filter digest, actor digest, sort-key position, 15 min expiry); tampered/expired/other actor/route/filter -> 400 problem invalid_cursor (was 422 for Devices), never wider; actor scope re-applied by the server on every page; (sort key, _id) tie-break`
- Devices list moves to the codec; a Tribe 9 cursor is still accepted until the legacy sunset, always re-scoped to the actor
- no new HTTP routes: routes_digest unchanged

## Acceptance checks
- `tests/test_t11_p2_cursor.py`
- Q-3 1,000 fuzzed cursors -> 0 widened
- JRN-4..6
- `tests/test_t9_p1_devices.py`

## Rulings
- (none)

```json freeze
{
 "baseline": "f7adf86cac1456d018322a88cf9ad9a53c1b86c5",
 "checks": [
  "tests/test_t11_p2_cursor.py",
  "Q-3 1,000 fuzzed cursors -> 0 widened",
  "JRN-4..6",
  "tests/test_t9_p1_devices.py"
 ],
 "contracts": [
  "CS-158 REQ-7..11: one cursor codec: opaque HMAC-signed token (version, route, filter digest, actor digest, sort-key position, 15 min expiry); tampered/expired/other actor/route/filter -> 400 problem invalid_cursor (was 422 for Devices), never wider; actor scope re-applied by the server on every page; (sort key, _id) tie-break",
  "Devices list moves to the codec; a Tribe 9 cursor is still accepted until the legacy sunset, always re-scoped to the actor",
  "no new HTTP routes: routes_digest unchanged"
 ],
 "created_utc": "2026-12-04T06:54:10Z",
 "depends": [],
 "owns": [
  "backend/modules/identity/devices.py",
  "backend/modules/identity/routes.py",
  "backend/modules/platform_api/*",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T11-P2",
 "rulings": []
}
```
