# Tribe 4 · P6 · One icon family everywhere

Labels: **observed** = this pocket's run, 2026-12-03 (UTC).

**Family:** Lucide (ISC licence), through `lucide-react-native` 1.87.0 on `react-native-svg` 15.16.0. Both were added with `npx expo install`, so they are SDK 58 matched.
- **Style:** outline, stroke 1.75 (`layout.iconStroke`), 22 px (`layout.iconSize`), coloured by the caller's text-role token.
- **Canonical map:** `mobile/src/design/icons.ts` maps semantic names to glyphs:
  - tabs: home, colleges, tribes, connections, create
  - title bar and navigation: search, inbox, profile, close, back, unavailable
  - post types: post, question, event, photo, confession
  - Each glyph is imported on its own path (`lucide-react-native/icons/<name>`), so only these are bundled.
- **Usage:** the registry, the sheet and the screens use semantic names only. `src/shell/icon.tsx` is the one renderer.
- **expo-symbols:** no longer imported anywhere in `app/` or `src/`. The package stays installed but unused.
- **Guard test:** a new registry test checks that every tab icon is a key in `icons.ts`, and that no file other than `icons.ts` imports `expo-symbols` or `lucide-react-native`.

## Bundle, before → after [observed] (`expo export --platform web`)
| Measure | Before P6 (`fb7afe6`) | After P6 | Change |
|---|---|---|---|
| Web JS, gzip −9, all `*.js` | 593,659 B | 581,457 B | −12,202 B |
| Font files | 965,940 B (Material Symbols 961,912 + Fraunces 4,028) | 4,028 B (Fraunces only) | −961,912 B |
| **Total web download** (JS gzip + fonts) | 1,559,599 B | 585,485 B | **−974,114 B (−62 %)** |
| All exported files, raw | 3,481,775 B | 2,513,412 B | −968,363 B |
| JS vs Tribe 4 baseline (535,987 B) | +57,672 B | +45,470 B (+44.4 KB) | within Plan +120 KB |

On the preview, `document.fonts` now lists only `Fraunces-Wordmark`, and the shell draws its icons as `<svg>` (9 on Home).

## Checks
- `tsc --noEmit`: 0
- `eslint app src`: 0
- `node --test`: 14/14
