# T12-P4 · Expo client: results

## Impact list
- **New:**
  - `mobile/src/features/auth/client-build.ts`: a pure store. `noteResponse` takes a 426 `upgrade_required` or a `Deprecation` header; there is also a dismissal, kept in memory, one per session.
  - `client-build-ui.tsx`: `UpgradeGate`, a plain full-screen notice that keeps the Sign out button while signed in, and `DeprecationNotice`, a dismissible notice (D-35).
- **`api.ts`:**
  - Sends `x-tribe-platform` (ios, android or web, from `EXPO_OS`).
  - Every response goes through `noteResponse`.
- **`retry.ts`:** `endpoint_fenced` joins the Tribe 11 busy codes. It waits for `Retry-After` plus jitter, retries at most 2 times, then shows "Try again in a moment". A 426 is never retried.
- **`i18n/strings.ts`:** `update.title`, `update.body`, `update.notice` and `update.dismiss`, in English and Hindi with no final period, all required in Hindi.
- **`app/_layout.tsx`:** `UpgradeGate` wraps the stack and `DeprecationNotice` sits beside it. The icon prewarm logic is unchanged.
- **Not touched:** `frontend/` (12w mirrors this).

## Results
| Check | Result |
|---|---|
| Mobile tests (`node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"`) | **40 / 40 pass** (36 before + 4 new in `client-build.test.mjs`) |
| `npx tsc --noEmit` / eslint on the 6 changed files | exit 0 / exit 0 |
| JRN-9: 426 | only `upgrade_required` switches to the upgrade screen; it is never retried, and the deprecation notice gives way to it |
| JRN-9: Deprecation | one notice. Once dismissed, it stays dismissed for the session even though later responses still carry the header; it comes back in a new session |
| JRN-9: `endpoint_fenced` | 2 retries of 6.25 s (`Retry-After: 5` + jitter), then busy → "Try again in a moment" |
| Preview bundle | web preview loads (Home and tabs render) after the mobile restart |

Note: the shipped registry holds only 1.0.0 (current), so the preview can't show the upgrade screen or the notice live. Their logic is proved in the tests above.
