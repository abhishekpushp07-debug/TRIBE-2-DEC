# Freeze · T8-REQ30

- **Baseline commit:** `366da040a3e8ca86186f577126c4212fbcab47c2`
- **Frozen:** 2026-12-03T14:08:47Z

## Owned files
- `backend/modules/*/tests/*`
- `backend/tests/*`
- `docs/*`

## Dependencies
- shared preview mongod (1024 open-file soft limit)

## Shared contracts touched
- `test helper tests/worker_db.py`

## Acceptance checks
- one database per worker, pools closed
- peak open files < 60% of limit across 5 full runs
- `harness 0/2`

## Rulings
- (none)

```json freeze
{
 "baseline": "366da040a3e8ca86186f577126c4212fbcab47c2",
 "checks": [
  "one database per worker, pools closed",
  "peak open files < 60% of limit across 5 full runs",
  "harness 0/2"
 ],
 "contracts": [
  "test helper tests/worker_db.py"
 ],
 "created_utc": "2026-12-03T14:08:47Z",
 "depends": [
  "shared preview mongod (1024 open-file soft limit)"
 ],
 "owns": [
  "backend/modules/*/tests/*",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T8-REQ30",
 "rulings": []
}
```
