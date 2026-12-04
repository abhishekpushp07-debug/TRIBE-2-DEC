# T12-P3 · CS-162 endpoint fences: results

## Impact list (shared contract)
- **New:** `platform_api/fence.py`: the check, plus the operator CLI `disable`, `throttle`, `clear` and `status`.
- **`platform_flags/registry.py`:** registry **v7**.
  - Adds 6 keys, `fence.{me,devices_list,devices}_{disabled,throttle}`, all default off, with audience `fence` and the new risk class `ops`.
  - Because of `ops`, a risk-class emergency-off of product lanes never lifts a fence; `emergency-off --key fence.<target>_<mode>` lifts one at once.
  - The keys appear in the signed `/api/v1/flags` payload like every key. Clients ignore unknown keys.
- **The control channel is the flags store:** `set_rule` with scope `environment`, a reason and a required expiry. That gives the audit entry and the epoch bump (about 1 s reload); there is no second channel.
- **`budgets.py`:** fences are checked inside the existing middleware, after the build policy and before budgets.
- **`identity/routes.py`:** the fence targets (`me`, `devices_list`, `devices` covering every Devices route). The emergency routes are sign-out, ending a device, signing out others and removing a method.
- **Operator checks:** a valid, unexpired, unused probe token (`x-probe-token`) passes with its own quota; it is checked, not consumed.
- **Answers:**
  - `disabled`: `503` problem `endpoint_fenced` with `Retry-After: 5` and `mode`.
  - `throttle`: 2/s, burst 5 for the route; the excess gets the same 503.
  - Emergency quota: 5/s, burst 20 per caller; past it, `429 rate_limited`.
  - If the flags store can't be read, fences fail open.
- **Tests updated:** `tests/test_t10_p1_schema.py` (registry version is now at least 6).
- **Routes:** none added.

## Results
| Check | Result |
|---|---|
| `tests/test_t12_p3_fences.py` | 4 passed. Tribe 5 and 8–12, probe, release and flags suites: **281 passed**. Harness `read-only` exit 0 |
| JRN-6 / Q-5 (in-process, 5 runs, 8 actors loading Profile and Methods) | applied ≤ **1.04 s**, cleared ≤ **1.03 s** (Must 5, Plan 2). `503 endpoint_fenced` with `Retry-After`, while Profile stayed 200 |
| Q-4 | 964 unfenced requests under load (latest run), **0 errors**. 15 audit entries (one fence and two clears per run) |
| Live preview, operator CLI (`live_probe.json`, 5 runs, 2 accounts loading) | applied ≤ **1.06 s**, cleared ≤ **1.08 s**, both including the CLI. 198 unfenced requests, **0 errors** |
| JRN-7 (fence on the shared `devices` route) | ordinary list and rename → 503. An operator check with a valid probe token → 200; a forged token → 503. Ending devices (account security) passes 20 times, then `429` (its own quota) |
| Throttle | 30 at once → at most 7 served, the rest `503` with `mode: throttle` |
| Emergency-off | `emergency-off --key fence.devices_list_disabled` lifts the fence within 5 s |
| Expiry and fail-open | a fence without `--expires-in` is refused. With the store down, no fence applies |
