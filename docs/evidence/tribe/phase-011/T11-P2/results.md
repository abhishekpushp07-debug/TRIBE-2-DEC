# T11-P2 · CS-158 shared cursor codec: results

## Impact list (shared contract)
- **New:** `backend/modules/platform_api/cursor.py`. Token `c1.<payload>.<mac>`; HMAC-SHA256 (key derived from `IDENTITY_TOKEN_PEPPER`, label `api_cursor.v1`). It carries the version, route, filter digest, actor digest, position and a 15-minute expiry. Only the canonical base64 spelling is accepted.
- **`identity/devices.py`:** the Devices list issues codec cursors (route `identity.devices.list`, actor = account, no filter). The sort and keyset are unchanged: `(last_used_at, _id)` desc, then undated rows by `_id`.
  - Tribe 9 cursors are still read until `LEGACY_UNTIL` (2027-01-31 UTC), always re-scoped to the actor.
- **`identity/routes.py`:** a bad cursor is `400 invalid_cursor` (canonical problem). **Tribe 9 answered 422.** The Expo client doesn't branch on that status. `tests/test_t9_p1_devices.py` was updated to match.
- **Consumers:** the Expo Devices screen (passes `next_cursor` back as is) and the web mirror. No route added; `routes_digest` is unchanged.
- **Tester-owned `backend/e1_tests/`:** these still assert the Tribe 9 `422` and were not edited (outside REQ-19).

## Paging mode (REQ-10)
Snapshot-free keyset with a unique `(sort key, _id)` tie-break. Sessions created after page 1 sort ahead of the cursor, so they never duplicate or displace existing rows; they appear on the next first-page load. The server applies the actor's scope (`account_id`, not revoked) to every page whatever the cursor says.

## Results
| Check | Result |
|---|---|
| `tests/test_t11_p2_cursor.py` | 3 passed. With P1, Tribe 9 and identity suites: 71 passed |
| JRN-4 (120 sessions, page 50, 5 inserted between each page) | 3 pages, 120 returned, 0 duplicates, 0 skipped. All 10 inserted rows are on the next first page |
| Q-3 (1,000 fuzzed cursors, 10 kinds × 100) | **0 widened items**. Tamper, truncate, other actor, other route, other filter, expired, forged, garbage and re-sealed-for-another-actor → `400 invalid_cursor` |
| Tribe 9 cursor aimed at another account's rows (`legacy_foreign` × 100) | 200, but only the caller's own rows |
| JRN-5 / JRN-6 | covered above. A Tribe 9 cursor is accepted (200, own rows only); after `LEGACY_UNTIL` → `400` |
| Live preview (`live_probe.json`) | 60 sessions: 2 pages, 0 duplicates / skipped / foreign. Another actor's or a tampered cursor → `400 invalid_cursor`; a Tribe 9 cursor → 200 with 0 foreign rows |

## Ruling (owner, after P2)
**Ruling 1:** keep the fixed sunset `LEGACY_UNTIL = 2027-01-31` UTC. Tribe 9 cursors exist only on preview, because production identity was never deployed, so no production-cutover rule is needed.

Originally requested:
REQ-11 says "until that cursor expires", but Tribe 9 cursors carry no expiry. The sunset is therefore a fixed date in code (`LEGACY_UNTIL`); proposed: production cutover + 15 min, set at T11-C.
