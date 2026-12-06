# Tribe 18 · P3c: Expo Delete account (CS-024, REQ-111/112; D-65)

Mobile only. It adds no backend routes and uses the four P3a routes through the T11 client (`authed`).

## Built
- **Settings → Profile → Delete account** (`profile-delete-account-row`): shown while `identity.erasure` is on. It
  is the third row in the Blocked/Muted group (`blocked-row.tsx` `ROWS`).
- **`app/delete-account.tsx` → `src/features/account/delete-screen.tsx`:**
  - **Explain step:** what is deleted, what is kept and why (security records with IDs only for 400 days, other
    people's blocks of you, the erase register), the 14 days, how to cancel, and that other devices are signed out.
  - **"Delete my account":** this first sends `POST /api/v1/account/deletion` with no code.
    - A sign-in on this device under 10 minutes old is proof enough.
    - Otherwise the server answers 403. The app then calls `POST /api/v1/account/deletion/code` and shows the code
      step: the code input (auto-submits at 6 digits), resend, and a note that the code can't sign you in.
  - **Pending:** the date and "Cancel deletion" (`DELETE ?rev=`).
    - A 409 shows "Deletion has already started".
    - If the server still says `pending` (another device moved the rev), the screen shows "This changed on another
      device" and reloads the status.
- **Pending banner** (`src/features/account/banner.tsx`, testIDs `tabs-deletion-banner` and
  `profile-deletion-banner`): shown over every tab and on Profile while a deletion is pending. A sign-in during
  grace shows it, and only a tap on its Cancel cancels. Sign-in never does.
- **Once erasing starts:**
  - The server revokes every session, so the next call gets a 401. The T9-R1 refresh-refusal path then signs the
    device out and goes back to Welcome.
  - `session.set()` now clears the query cache and also expo-image's memory and disk caches when leaving
    signed-in, for any sign-out.
  - Welcome shows a neutral "This account is closed" (`welcome-account-closed`) when the remembered deletion date
    has passed.
  - A new sign-up with the same email gets a new, empty account. Its first status read clears the remembered date.
- **Copy:** 29 new strings, all in English and Hindi, all in `requiredHindi`, and all under the copy rule (no `!`,
  no trailing period, no `...`).
- **Contract:** the 4 deletion routes are in mobile `src/contract/api-use.json` `unchecked`. They are new in T18,
  so the N-1 server (T17-C1) doesn't have them.

## Shown on the Expo web preview (real screenshots, 390×844)
1. `1-explain.jpg`: what is deleted and kept, and why.
2. `2-pending.jpg`: after "Delete my account", the pending state with the date and Cancel. A fresh sign-in, so no
   code was needed.
3. `3-after-cancel.jpg`: after Cancel, back to the explain step. The note "Deletion cancelled. Your account is
   back" was asserted from the DOM.
4. `4-sign-in-during-grace-banner.jpg`: requested again, then a new sign-in in a fresh browser. Home shows the
   banner with Cancel, and the browser sent **0 DELETE requests**.
5. `5-requested-again-still-pending.jpg`: Delete account still shows pending after that sign-in.

**Fix found by the demo:** after Cancel → Delete again, the old "Deletion cancelled" note stayed beside the new
pending card. `start()` now clears the note, and screenshot 5 is from the fixed build. The demo also found a
duplicate `deletion-banner` testID (the tabs and profile instances are both mounted on web). The banners now have
`tabs-` and `profile-` prefixes.

- **Sink codes used: 2** (one per sign-in). No erasure code was needed, because the sign-in was fresh.
- **Code-request route:** Playwright replaced `/auth/email/request` with a fake answer, so no extra code was sent.
- **Account used:** a synthetic sink address made by `e1_tests/conftest.fresh_email`, created for this demo. It is left
  **pending**, due on 19 December 2026. The runner is live in preview since T18-R1, so it will erase this synthetic
  account on that day. No real tester account was touched, and no erase was forced.
- **Left out of the evidence:** the profile screenshot, because it shows a masked email.

## Checks
- **Mobile:** tests **62/62** (56 before, plus 6 new in `src/features/account/__tests__/logic.test.mjs`); `tsc`
  clean; `eslint` 0 errors (the 2 warnings are in the vendored `noble-ed25519.ts`).
- **Backend:** see the T18-R1 and P3c report. The full suite, the gates, the harness and hygiene were all run on
  the final tree.

## Notes
- **Tabs banner:** it is an overlay under the title bar, so it can cover the first line of a tab's content. An
  inline slot in `TabScreen` would avoid that, but needs a shell change outside this pocket.
- **Never on screen during the 14 days:** the `erasing` and `erased` states. Those show up only as a 401 and the
  Welcome note. They are not demoed live, because no erase was forced.

## Backend checks on the final tree
These are shared with T18-R1 (see `../T18-R1/results.md`): **923 passed, 6 skipped**; the gates `[]`; the harness
exits 0 with hygiene clean; preview is unpaused and the breaker is on auto.
