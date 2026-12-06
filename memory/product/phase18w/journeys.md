# Tribe 18w — Journeys (web mirror)

Run on desktop web at the preview URL. Sign in with the email code flow in `/app/memory/test_credentials.md`. Two members are needed for block and mute: A and B, each with a fresh `delivered+<label>@resend.dev` address.

Preview limit (D-64): there is no campus yet, so B's card is already "unavailable" to A before any block. The visible-card state is proven by fixture tests on the backend. On web, the More menu still has to work on `/u/:handle`, and the lists are the observable proof.

## 18w-a · Block and mute
- **JRN-18w-1** (18w-a)
  - steps: A opens `/u/<B's handle>`, opens More, taps Block and confirms. A then opens Profile → Blocked accounts and taps Unblock on B.
  - expected:
    - The confirm dialog shows the same explanation as Expo, in the active language.
    - After confirming, the card answer is the canonical unavailable state.
    - Blocked accounts lists B's handle. After Unblock the list shows its empty state.
    - Cancelling the dialog changes nothing (no POST is sent).
- **JRN-18w-2** (18w-a)
  - steps: A opens `/u/<B's handle>`, opens More, taps Mute and picks 7 days. A then opens Profile → Muted accounts and taps Unmute.
  - expected:
    - Muted accounts lists B with the time left (about 7 days).
    - The four durations are offered: 8 hours, 7 days, 30 days, until unmuted.
    - After Unmute the list shows its empty state.
    - A failed request shows the error state with Retry, and the list is unchanged.
- **JRN-18w-6** (18w-a)
  - steps: A opens Blocked accounts and Muted accounts with nothing in them, then with more items than one page.
  - expected:
    - The empty state shows the empty copy.
    - "Show more" loads the next cursor page with no duplicate rows.

## 18w-b · Delete account
- **JRN-18w-3** (18w-b)
  - steps: A opens Profile → Delete account, reads the explanation, requests deletion (with the code step when the server asks for it), then taps Cancel in the banner.
  - expected:
    - The pending state shows the exact deletion date.
    - The inline top banner appears and pushes content down. It covers no control or text (screenshot proof at desktop width).
    - When the T12 notice also applies, the deletion banner stacks under it.
    - Cancel sends `DELETE ?rev=` and the banner disappears.
    - A 409 on cancel shows "Deletion has already started".
- **JRN-18w-5** (18w-b)
  - steps: While A's deletion is pending, A signs out and signs in again on web.
  - expected:
    - The banner is still shown after sign-in.
    - No DELETE is sent by the sign-in.
    - If a 401 arrives once erasing has started, the app signs out to Welcome and clears state and images.

## Regression
- **JRN-18w-4** (both)
  - steps: Web sign-in, Profile edit, photo upload and remove, Devices, sign-in methods, the T12 banners and the Tools link.
  - expected: All behave exactly as before 18w. No console errors. `contract check` returns `[]`.
