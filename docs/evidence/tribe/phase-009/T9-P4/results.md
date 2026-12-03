# Results · T9-P4 Expo screens (REQ-26..REQ-30, D-35)

**Honesty note:** the freeze was written at commit time, after the edits, with baseline `96e7523` (the P3 commit). The freeze check still proves every changed file sits inside the stated boundary.

## What was built
- **Profile** (`account-section.tsx`): two plain rows, *Devices* and *Sign-in methods*. Each row is shown only while its flag is on (`identity.devices`, `identity.backup_email`).
- **Devices** (`app/devices.tsx` → `features/auth/devices.tsx`): this device comes first, labelled *This device*. Rows show a name (label, or kind) and a band. *Rename* works inline, with a 422 shown as a plain message. *End* appears for other devices. *Sign out all other devices* shows while others exist, and *Load more* follows the keyset cursor.
- **Sign-in methods** (`app/sign-in-methods.tsx` → `features/auth/methods.tsx`): masked methods are listed, with *Remove* when the server says the method is removable. *Add backup email* runs an email step, then a code step. Server refusals (can't add, cap, last method, busy, wrong code, rate limit, network) map to i18n keys.
- **Sign-in** (`flow.ts`): a locked account now shows `auth.locked` after proof, instead of the server's English title.
- Existing tokens and components only (`Button`/`ErrorText` exported from `screens.tsx`, `BackButton`, design tokens). No new icons and no redesign.
- Every new string exists in English and Hindi, and every new key is in `requiredHindi`. Colours come from `useColors()`, so light and dark both work. Every control has a testID.

## Measured
| check | result |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| mobile tests (`node --test src/**/__tests__/*.test.mjs`) | 31 / 31 pass |
| eslint `src/features/auth/*.tsx` | no issues |
| JRN-15 UI (Expo web, 390×844, 4 sink codes) | sign in → Profile shows both rows → Devices lists *Web browser · This device · Active now · Rename* → Sign-in methods: add backup email through the screen → two masked `d…@resend.dev` rows with Remove; *Add* hidden at the 2-email cap |

## Notes
- The public preview host serves the web mirror on `/`. Expo web runs on port 3001, and the backend's identity origins do not include it. The UI probe proxied `/api` through Playwright with the allowlisted Origin, and nothing on the server changed.
- `/app/frontend` was not touched.
