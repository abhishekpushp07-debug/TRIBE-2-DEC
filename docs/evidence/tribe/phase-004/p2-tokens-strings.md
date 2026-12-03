# Tribe 4 · P2 · Design tokens and string table

Labels: **observed** = this pocket's run, 2026-12-03 (UTC).

## Files
- **`mobile/src/design/tokens.ts`** holds the canonical tokens, written once (REQ-4):
  - colour, light and dark, with the same keys
  - spacing ladder and gutters
  - radius, type, brand font, motion and hairline
  - shell layout
- **`mobile/src/design/index.ts`** is the React Native face of the tokens: `useColors`, `useScheme`, `raised`, `hairlineWidth` and `fontSources`.
- **`mobile/src/design/fonts/`** holds the Fraunces wordmark face. It is SIL OFL, licence included.
  - Built from the Google Fonts variable file as a static instance: wght 560, opsz 72, SOFT 50, WONK 0.
  - Subset to the glyphs of "Tribe": 4,028 B.
- **`mobile/src/theme.ts`** keeps the starter's key names for `error-boundary.tsx`. Every value now maps from the tokens, and dark mode exists. It holds no hex of its own.
- **`mobile/src/i18n/strings.ts`** is the canonical string table, with English and Hindi values. Missing Hindi falls back to English.
- **`mobile/src/i18n/index.ts`** sets the active language from `navigator.languages` on web, or the Intl locale on native.
- **`mobile/eslint.config.js`** gains `no-restricted-syntax`, which bans literal `#hex`, `rgb()` and `hsl()` colours outside `src/design/` (REQ-5).
  - This is a one-block edit to a `mobile/` root file outside the subpaths REQ-26 lists. It is needed to meet REQ-5.

## Lint rule proof [observed]
| Input | Exit |
|---|---|
| `npx eslint app src` (real code) | 0 |
| A planted `"#0E6E5C"` and a `rgba(…)` template in `app/planted.tsx` (stdin, never written) | 1, 2 errors |
| The same hex in `src/design/planted.ts` (stdin) | 0, allowed inside `design/` |

## Unit tests [observed]
Command: `node --test "src/**/__tests__/*.test.mjs"`. Node 24 type stripping is used, with no new dependency.
- **Results:** 8 tests, 8 passed. Contrast is 44 pairs, 0 below floor.
- **Contrast control:** a deliberately weak pair is caught.
- **Strings:** English is present for every key, and Hindi for every tab and core action.
- **Fallback:** an entry without Hindi falls back to English.
- **Copy rules:** no `!`, no trailing period, no `...`.

Contrast table (floor: body 4.5, UI 3):
```
light textPrimary   on ground  15.52 (min 4.5)
light textPrimary   on surface 16.48 (min 4.5)
light textPrimary   on sunken  13.94 (min 4.5)
light textSecondary on ground  8.47 (min 4.5)
light textSecondary on surface 9.00 (min 4.5)
light textSecondary on sunken  7.61 (min 4.5)
light textMuted     on ground  5.81 (min 4.5)
light textMuted     on surface 6.18 (min 4.5)
light textMuted     on sunken  5.22 (min 4.5)
light accent        on ground  5.57 (min 4.5)
light accent        on surface 5.91 (min 4.5)
light accent        on sunken  5.00 (min 4.5)
light stampInk      on ground  8.70 (min 4.5)
light stampInk      on surface 9.24 (min 4.5)
light stampInk      on sunken  7.82 (min 4.5)
light danger        on ground  6.41 (min 4.5)
light danger        on surface 6.81 (min 4.5)
light danger        on sunken  5.76 (min 4.5)
light onAccent      on accent  5.91 (min 4.5)
light focusRing     on ground  5.57 (min 3)
light focusRing     on surface 5.91 (min 3)
light focusRing     on sunken  5.00 (min 3)
dark  textPrimary   on ground  15.46 (min 4.5)
dark  textPrimary   on surface 14.23 (min 4.5)
dark  textPrimary   on sunken  12.53 (min 4.5)
dark  textSecondary on ground  9.59 (min 4.5)
dark  textSecondary on surface 8.83 (min 4.5)
dark  textSecondary on sunken  7.77 (min 4.5)
dark  textMuted     on ground  6.29 (min 4.5)
dark  textMuted     on surface 5.79 (min 4.5)
dark  textMuted     on sunken  5.10 (min 4.5)
dark  accent        on ground  7.88 (min 4.5)
dark  accent        on surface 7.25 (min 4.5)
dark  accent        on sunken  6.38 (min 4.5)
dark  stampInk      on ground  9.45 (min 4.5)
dark  stampInk      on surface 8.70 (min 4.5)
dark  stampInk      on sunken  7.66 (min 4.5)
dark  danger        on ground  8.18 (min 4.5)
dark  danger        on surface 7.52 (min 4.5)
dark  danger        on sunken  6.62 (min 4.5)
dark  onAccent      on accent  7.48 (min 4.5)
dark  focusRing     on ground  7.88 (min 3)
dark  focusRing     on surface 7.25 (min 3)
dark  focusRing     on sunken  6.38 (min 3)
pairs 44, below floor 0
```

## Checks
- `tsc --noEmit`: exit 0
- `eslint app src`: exit 0
