# Web commit log (React mirror of the Expo app)

## Iteration 1 — phase-8w: Tribe web mirror of Expo T8-C3 (mobile at 7f5fcf8)
- **Commits** (one per pocket):
  - `a15f151` (a) tokens, strings, icons, registry, trusted keys generated from mobile/ + parity test
  - `4b63ec3` (b) shell: 5 tabs, side rail >= 1024 px, Create sheet, routes, stacked screens, not-found
  - `08b093b` (c) flags client: Ed25519 verify, Expo trusted-key rules, signed cache, defaults
  - `531702f` (d) sign-in behind identity flags, cookie + CSRF transport, auth gate, /auth-callback
  - `e6c6896` (d fix) no cookie refresh without the in-memory CSRF token
  - `e7c2749` (e) Profile (masked email, sign out) + Tools row
  - `80a8d93` drop the starter PostHog snippet (Q-6, parity with Expo +html.tsx)
  - `34a659a` (f) checks harness + clsx instead of tailwind-merge
  - `2810148` parity fix: radius tokens, RN-web System font stack, 64 px stacked header
- **Date**: 2026-12-03
- **Files**: frontend/scripts/**, frontend/src/{generated,i18n,flags,shell,features,pages}/**, frontend/src/{App.js,index.js,index.css}, frontend/public/index.html, docs/evidence/web/phase-8w/**
- **Mobile files referenced**: app/** (all routes), src/shell/*, src/design/{tokens,icons,contrast,index}.ts, src/i18n/*, src/flags/{index,verify,state,trusted_keys}.ts, src/features/auth/*, src/features/aitools-link/*, src/components/error-boundary.tsx, app.json

## Iteration 2 — phase-9w: web mirror of Tribe 9 (mobile at f28ff98)
- **Commits** (one per pocket):
  - `f2d1522` (1) regenerate src/generated (Tribe 9 strings, en + hi)
  - `94e1d57` (2) reload restore: /me 401 → one cookie refresh → /me; CSRF in memory
  - `2cdc936` (3) Profile rows + Devices + Sign-in methods; t9 copy-parity test
  - `1a80441` (3 follow-up) keyboard focus kept after End / Sign out others / Remove
  - `caa98b3` (4) locked message; clean sign-out (refused refresh signs out, onLeave clears flow, gate-only reset)
  - evidence + memory commit (see git log)
- **Date**: 2026-12-04
- **Files**: frontend/src/generated/strings.js, frontend/src/features/auth/{session.js,flow.js,account-section.jsx,manage.jsx,devices.jsx,methods.jsx}, frontend/src/App.js, frontend/scripts/__tests__/t9.test.mjs, docs/evidence/web/phase-9w/**
- **Mobile files referenced**: app/{devices,sign-in-methods,profile,_layout}.tsx, src/features/auth/{api,session,gate,flow,screens,manage,devices,methods,account-section}.ts(x), src/i18n/strings.ts
