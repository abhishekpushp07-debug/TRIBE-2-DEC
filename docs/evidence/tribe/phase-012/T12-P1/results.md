# T12-P1 · CS-160 client builds: results

## Impact list (shared contract)
- **New:** `platform_api/builds.py`, the registry (platform, version, stage, window end, deprecation date) and the policy.
  - Shipped registry: **1.0.0 `current` on ios, android and web**. No deprecated or blocked build exists yet.
  - A future deprecated or blocked row must be at or above the flag floor (`MIN_APP_VERSION` 1.0.0), or version-gated features are already off for it.
- **Where it runs:** inside the existing `BudgetMiddleware` call (`platform_api/budgets.py`), before fences and budgets. **No `server.py` change.**
- **`identity/routes.py`:** registers the never-blocked routes. These are sign-out, ending a device, signing out others, and removing a method.
- **Headers:** `x-tribe-app-version` (existing), plus an optional `x-tribe-platform` (new; ios, android or web). Responses for deprecated builds add `Deprecation: @<epoch>` (RFC 9745) and `Sunset: <HTTP-date>` (RFC 8594).
  - **Web (12w):** for these to be readable, they must be exposed through CORS (`expose_headers`), which is not set today.
- **Consumers:** Expo (P4) and web (12w). A blocked build gets the new **426** `upgrade_required` problem on writes.
- **Routes:** none added.

## Results
| Check | Result |
|---|---|
| `tests/test_t12_p1_builds.py` | 3 passed. With the T11 suites: 24 passed |
| JRN-1 (test registry 1.2.0 current, 1.1.0 deprecated, 1.0.5 blocked) | current and unknown (`4.2.0`): Profile and rename 200, no headers. deprecated: 200 plus `Deprecation: @1796342400` and `Sunset` (2027). blocked: Profile and Devices-list reads 200, rename **426 `upgrade_required`** (problem); ending a device and sign-out 200. missing: as today (no version is below the flag floor, so identity gives the one 404) |
| REQ-4 counting | `COUNTS[(platform, bucket)]`, e.g. `ios/4.2.x`, `unknown/missing`. Logged at most every 5 min |
| JRN-2 (7 old payload shapes × 4 builds = 28) | statuses {400, 404, 422, 426}: **0 server errors**; the blocked build's writes are all 426; the session row is unchanged (no partial write) |
| Preview smoke | `/api/v1/flags` with 1.0.0: 200, no `Deprecation` |

## Notes
- Unknown versions above the floor evaluate flags with their own version (unchanged; flags code is outside REQ-17). Today that equals the oldest supported build (1.0.0), because no rule targets a higher version.
- The live proof of deprecated and blocked waits for a real second build row; in-process it uses the test registry above.
