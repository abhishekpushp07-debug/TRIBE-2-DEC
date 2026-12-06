# Web iteration 4 (phase-12w): Tribe 12 P4 client behaviour (mirrors Expo 39e591c)

## What changed (one commit; no existing layout or style changed, D-35)
- **`features/auth/client-build.js` (new):** a line-for-line JS copy of mobile `client-build.ts`.
  - `noteResponse(status, code, deprecation)`: a 426 with `upgrade_required` sets `upgradeRequired`; any `Deprecation` header sets `deprecated`.
  - `dismissDeprecation`, `showDeprecationNotice`: the notice shows when deprecated, not dismissed, and not blocked. State is in memory only.
- **`features/auth/client-build-ui.jsx` (new):**
  - `UpgradeGate` wraps the routes inside `AuthGate` in `App.js`. On 426 it replaces the app with a plain screen: the shared `update.title`, a web body, and Reload. Reload is a hard reload: it fetches the page with `cache: "reload"`, then calls `location.reload()`. Sign out is shown while signed in; the server never blocks it.
  - `DeprecationNotice`: fixed at the top, `role="status"`, with the shared `update.notice` and `update.dismiss`.
- **`i18n/web-strings.js` (new) + `tWeb()`:** `update.web.body` and `update.web.reload` in en and hi.
  - The shared body says "Update it from your app store", which is wrong for a browser. The shared table has no Reload label.
  - The user accepted the default: keep these two lines on the web. Move them into the shared table if mobile adds web wording.
- **`api.js`:** calls `noteResponse` on every response and sends `x-tribe-platform: web`. The flags and Tools-link fetches send it too (every place that sends `x-tribe-app-version`).
- **`retry.js`:** `endpoint_fenced` added to `BUSY_CODES`, as mobile. A 503 fence therefore retries after Retry-After plus jitter, at most twice, then "Try again in a moment".
- **Generated strings:** `gen-shared.mjs` regenerated them with `update.title`, `update.body`, `update.notice` and `update.dismiss`.
- **`scripts/__tests__/client-build.test.mjs` (new, 4 tests; 24 in total):**
  - store parity with mobile over 216 event sequences;
  - the update strings in en and hi, with no final period;
  - all 3 app-version sites send the platform header;
  - `web-use.json` equals the endpoints the web source calls (method + path).

## docs/contracts/web-use.json (pre-filled by the backend agent in 17ada02 as a copy of mobile's; audited here)
- **Order kept:** `tests/test_t12_p2_contract.py` indexes `uses[6]` as `GET /me`.
- **`requires` trimmed to what the web code reads:**
  - `/session`, `/refresh` and `/me` → `account` and `account.email_masked`. Their `csrf_token` is read only when present, so it is not required.
  - `/email/request` → none (only `r.ok` is read).
  - `GET /devices` → `created` dropped.
- **`unchecked` (new top-level key):** `GET /api/v1/integrations/aitools-link` → `url`. The web reads it, but the route is `include_in_schema=False`, so the N-1 contract has no operation to check it against. Declaring it under `uses` would fail the gate with `missing_operation`.
- **Contract results:** `python -m modules.platform_api.contract check` → `findings: []`. With `pytest tests -k contract -q -n 0`: 14 passed. The brief's `-p no:xdist` form errors by design: `pytest.ini` says serial is `-n 0`.

## Evidence: docs/evidence/web/phase-12w/run_12w.py → results/checks.json, screens/
- Product ticket (`t10c.ticket`), 0 sink codes, stubbed bodies and headers copied from the server's builds.py and fence.py.
- The synthetic account uses a `tscheck` address so that `devhelp.delete_account` really deletes it (returns 1).
- **Correction to 11w:** the 11w runs used `delivered+w11-…` addresses. `delete_account` only deletes `tscheck` accounts, so it returned 0 and the 11w evidence line "synthetic account deleted" was wrong. All three 11w accounts, plus one from a crashed 12w run, were deleted in 12w with the same three deletes; afterwards, 0 are left.
- **Concern (parity with Expo):** the deprecation notice sits over the top of the screen and covers the header's Back and title until dismissed. Expo's absolute notice does the same.
- **Harness lessons:**
  - Programmatic `focus()` gets no `:focus-visible` ring; use Tab.
  - Playwright doesn't show the network-level cache headers of a `cache: "reload"` fetch.
  - Python 3.11 rejects nested same-type quotes in f-strings, though the linter accepts them.
- `memory/web/commit_log.md` is outside this phase's allowed paths, so it was not updated; this file records the commit.

## 12w-R1 (mirrors Expo T12-R2, 49285c1)
- **Notice → banner:** `DeprecationNotice` (fixed overlay) became `DeprecationFrame` in `client-build-ui.jsx`. It is an inline banner in the page flow with a bottom hairline, `pl-5` and the top safe-area padding, followed by the app. In `App.js` it wraps `<Outlet />` inside `UpgradeGate`, as Expo wraps the Stack.
  - The web shell scrolls the document, and headers, rail and tab bar are `sticky`, so nothing is ever drawn over the banner or under it. Scrolling takes the banner away and the sticky headers keep the top.
  - Deliberate web difference: Expo zeroes the top inset below the banner. The web keeps each header's own `env(safe-area-inset-top)` padding, because once the banner scrolls away the headers need it. So there is a small gap under the banner on notch phones only.
- **Contract:** `web-use.json` moves `GET /api/v1/integrations/aitools-link` (requires `url`) from `unchecked` into `uses`, appended so `uses[6]` stays `GET /me`. It is identical to mobile's entry. The N-1 snapshot's `x-hidden` covers it: the real file gives 0 findings, and a copy that requires `label` gives `missing_response_field`. `pytest tests -k contract -q -n 0`: 14 passed. `contract check`: `findings: []`.
- **Evidence:** `run_12w_r1.py` → `results/r1-banner.json` and `screens/r1-banner-{390,1440}-{home,devices}.png`. `run_12w.py` was rerun (all pass), and now asserts that the notice does not overlap Back.
- **Harness lessons:**
  - A Playwright trial click scrolls its target into view. A one-viewport-tall rail below a 45 px banner scrolls the page, so measure positions and take screenshots before such checks.
  - The image viewer caches by path; verify rewritten images by pixels.
