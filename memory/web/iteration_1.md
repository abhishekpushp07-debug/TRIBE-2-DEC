# Web iteration 1 (phase-8w)

## What exists
- **Generated shared sources:** `frontend/src/generated/`, written by `frontend/scripts/gen-shared.mjs` from mobile/ through Node type stripping. Never hand-edit them. After any mobile change to tokens, strings, icons, registry, keys, link strings or the app version, re-run `node scripts/gen-shared.mjs`.
  - Contents: tokens.js, tokens.css (CSS vars light/dark, `tr-bg-*`/`tr-fg-*`/`tr-bd-*`/`tr-type-*`/`tr-brand` classes, --radius-*, --motion-*, --ease-*), icons.js, strings.js, registry.js, flags.js and the Fraunces font.
- **Tests:** `cd frontend && node --test "scripts/__tests__/*.test.mjs"` runs 13 tests.
  - Drift, token equality and 44 contrast pairs.
  - Icon map against icons.ts (same Lucide 1.87.0 release).
  - Strings and Hindi coverage.
  - Differential checks of the flags state, trusted keys, registry, pickLanguage and AItools link rules against mobile's own modules.
- **Routes** (react-router v7 data router + ScrollRestoration):
  - `/` → `/home`.
  - TabsLayout (`/home /colleges /tribes /connections`) with the bottom bar below 1024 px and the side rail at 1024 px and up.
  - The Create sheet is a Radix Dialog, with drag-to-dismiss on the handle (sheet-drag.js).
  - `/search /inbox` (StackedScreen), `/profile` (pages/profile.jsx).
  - `/welcome /sign-in/email /sign-in/code /sign-in/age(?declined=1) /auth-callback`.
  - `*` NotAvailable, plus ErrorScreen as the errorElement.
- **Flags:** `src/flags/`, mirroring mobile.
  - Preview build = NODE_ENV development OR REACT_APP_BACKEND_URL contains ".preview.".
  - The client sends `x-tribe-app-version` = mobile app.json version (1.0.0); the backend gates identity flags by app version.
- **Auth:** `src/features/auth/`, using the cookie transport.
  - CSRF is held in memory only; nothing goes to Web Storage.
  - The gate holds a plain ground until the flags and the session are known.
- **Light/dark** follows the OS through CSS media. **Language** follows navigator.languages, as on Expo web.

## Decisions (reasons)
- Bottom bar and rail use `<nav>` with links + one button and aria-current, not role=tablist. This follows web semantics; labels, order and icons are unchanged.
- CSRF is kept in memory, not storage (REQ-11/Q-6). Consequence: after the 15-min access cookie expires, a full reload cannot refresh, because the server requires CSRF on refresh, so the user sees Welcome. This is a backend-contract item, reported.
- PostHog was removed from index.html: privacy/Q-6, parity with Expo. emergent-main.js was kept.
- @noble/ed25519 (npm, the same library mobile vendors) with WebCrypto SHA-512. lucide-react was pinned to 1.87.0 to equal mobile's glyphs.
- Freshness (7 days / future) is applied to the cached copy only, exactly like mobile state.ts.

## Evidence
- Location: /app/docs/evidence/web/phase-8w/. Harnesses: run_journeys.py, run_checks.py, run_parity.py; tools/ holds the sink, expire, sign_flags and serve_build helpers.

## Known items
- Upstream Emergent email returned 429 during the session; tests then used the operator sink.
- The sink's own limit is 20 per hour.

## Evidence hygiene (post-fork)
- Scanner on docs/evidence/web/phase-8w: 46 hits (18 url, 28 env_value) before, 0 hits / exit 0 after. Repo-wide default scan is also 0 hits.
- New tools/hosts.py resolves origins at run time. Web: REACT_APP_BACKEND_URL. Expo web: EXPO_PACKAGER_PROXY_URL. Both come from the environment first, then frontend/.env or mobile/.env. Auth provider: GOOGLE_AUTH in frontend/src/features/auth/flow.js, or TRIBE_AUTH_URL. Loopback and fixture origins are built from parts. No literal host or URL remains in the scripts.
- The runners pass every results/*.json write through hosts.scrub(), so a new run cannot commit hosts again. Placeholders: <preview>, <expo-preview>, <loopback>, <auth-provider>, <tools-fixture>.
- JRN-11 previously had a stale pre-fork preview host hard-coded in its redirect check; it now uses BASE. Its recorded result also named that pre-fork host, which is now <preview> like the rest. All verdicts and numbers are unchanged, checked field by field against the pre-change commit.
- Run the browser harnesses with /usr/local/bin/python3.11 (it has playwright). /root/.venv has no playwright.
