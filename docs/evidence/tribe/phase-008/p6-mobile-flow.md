# Tribe 8 P6 · Mobile sign-in flow (REQ-22..25) [observed 2026-12-03 UTC, Expo web, 390 × 844]

- **Gate:** `mobile/src/features/auth/gate.tsx` is active only while `identity.email_otp` or `identity.google` is on in the **verified** flags.
  - **Preview:** both are on.
  - **Production:** builds trust no preview key (REQ-27), so the flags stay at their built-in default (off). The app behaves exactly as at T7, and `/welcome` and `/sign-in/*` redirect to `/`.
  - **No flash:** until the flags and the session are known, the plain ground covers the tabs.
- **Screens:**
  - **Welcome:** the Fraunces wordmark at 64/72 is its one moment. A line of copy follows, then "Continue with Google" and "Continue with email".
  - **Email entry:** the platform email keyboard and autofill.
  - **Code entry:** one numeric field with `textContentType oneTimeCode` and `autoComplete one-time-code`. A paste is stripped to its digits, and the code submits at 6 digits. "Send a new code" is offered.
  - **18+ confirmation:** "I am 18 or older" or "I'm under 18". Declining shows "Tribe is for students aged 18 and over" with no further action.
  - **Profile:** "Signed in as" with the masked email, and "Sign out", which returns to Welcome.
- **Transport:**
  - **Native:** the access and refresh tokens are kept with expo-secure-store (`storage.secure*`, keys `tribe_access_token` and `tribe_refresh_token`).
  - **Web:** only the server's HTTP-only cookies, plus the session-bound CSRF token in storage. It is not a credential on its own.
  - **On a 401:** one shared refresh, then one retry.
- **Google:**
  - **Web:** a redirect to the Emergent auth page, back to `/auth-callback#session_id=…`. The id is dropped from the address bar and exchanged on the server.
  - **Native:** `WebBrowser.openAuthSessionAsync` with `Linking.createURL("auth-callback")`.
- **Strings:** 28 new `auth.*` keys in English and Hindi in the canonical table. Six of them are in `requiredHindi`.
- **Unchanged (REQ-25):** the five-tab shell, flags and tokens.

## Observed on preview (Playwright, 390 px)
1. **Signed out:** the app opens on Welcome, with no tabs (`Colleges` count 0).
2. **Email sign-in:** Continue with email → a reserved test address (`d…@resend.dev`) → Continue, which sent a real email. The code came from the preview sink (not recorded) and was entered. The 18+ screen appeared → "I am 18 or older" → Home.
3. **After a full page reload on `/profile`:** "Signed in as d…@resend.dev". The session survived the reload through the HTTP-only cookie and `/auth/me`.
4. **Sign out:** back to Welcome.

## Checks
- Mobile: tsc 0, lint 0 errors (2 old warnings), tests 31 pass, 0 fail.
