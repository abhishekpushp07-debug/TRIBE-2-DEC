# Tribe 4 · Design review (design-review skill, tribe-design rules)

**Inputs:** the 54 screenshots in `screenshots/`: light and dark at 390 and 1280, plus Hindi light and dark at 390. They come from desktop Chromium on the Expo web preview. States: empty, plus the not-available state; no loading, error or long data exists yet, because there are no data screens. **Unverified:** feel on a real device (gestures, haptics, 120 Hz scroll), iOS Dynamic Type, and Android Back on hardware.

**Verdict:** it reads as a quiet native app, not a ported website.
- **Shell:** paper ground, ink text, and one ink-green selection per screen.
- **Brand:** the Fraunces wordmark is the only display face.
- **Signature:** the stamp appears exactly where the brief puts it, in Create, before posting.
- **Template test:** renaming the app leaves the stamp, the paper/ink palette and the honest copy, which are Tribe-specific. Little else carries identity yet, which fits an Operate shell with no content.

## Re-score after P6 (one Lucide icon family, 962 KB font removed) and P7 (drag-to-dismiss, stamp)
| Screen | Accessibility | Performance | Theming | Platform | Adaptivity | Total |
|---|---|---|---|---|---|---|
| Home, Colleges, Tribes, Connections | 4 | 4 | 4 | 3 | 4 | **19** each |
| Search, Inbox, Profile | 4 | 4 | 4 | 3 | 4 | **19** each |
| **Create sheet** | 4 | 4 | 4 | 4 | 3 | **19** (was 17) |
| Not available | 4 | 4 | 4 | 4 | 3 | **19** |

**Lowest: 19/20**, which meets the Plan (18). P0: 0, P1: 0.
- **Tabs and stacked screens, Platform 3:** JS tabs on iOS 26 (accepted ruling), and a custom web back button.
- **Create sheet, Adaptivity 3:** at 1280 the sheet is still bottom-anchored rather than a centred dialog.
- **Not available, Adaptivity 3:** a single column at 1280 with nothing to fill the width.
- **Resolved:** findings 1 and 2 (icon font, mixed icon sets) by P6; finding 4 (no drag) by P7; finding 6 (Tribes glyph) by Lucide `network`, which has the same stroke as the rest.

## Original scores at P5 (0–4 per dimension, total /20)
| Screen | Accessibility | Performance | Theming | Platform | Adaptivity | Total |
|---|---|---|---|---|---|---|
| Home | 4 | 3 | 4 | 3 | 4 | **18** |
| Colleges | 4 | 3 | 4 | 3 | 4 | **18** |
| Tribes | 4 | 3 | 4 | 3 | 4 | **18** |
| Connections | 4 | 3 | 4 | 3 | 4 | **18** |
| Search (stacked) | 4 | 3 | 4 | 4 | 4 | **19** |
| Inbox (stacked) | 4 | 3 | 4 | 4 | 4 | **19** |
| Profile (stacked) | 4 | 3 | 4 | 4 | 4 | **19** |
| Create sheet | 4 | 3 | 4 | 3 | 3 | **17** |
| Not available | 4 | 3 | 4 | 4 | 4 | **19** |

**Lowest: 17/20**, which clears the Must (16) and the Plan (18) is not met on one screen. P0: 0, P1: 0.

## Findings (grouped by root cause)
1. **[P2] Icon font weight.** `MaterialSymbols_400Regular.ttf` is 962 KB, the expo-symbols web/Android icon font.
   - **Where:** `src/shell/icon.tsx`; all screens.
   - **Rule:** expo-engineering §3/§9 (lightness) and Q-5's spirit (JS stays at +56 KB).
   - **Impact:** on a cold web load, icons appear about one font fetch after the text.
   - **Fix:** subset the font to the ~20 glyphs used (about 15 KB) in a later pocket, or switch to an SVG set once `react-native-svg` is approved.
   - This finding costs 1 Performance point on every screen.
2. **[P2] Icon set differs by platform.** iOS uses SF Symbols; Android and web use Material Symbols.
   - **Where:** `src/shell/icon.tsx`.
   - **Rule:** expo-engineering §6 ruling, "one cross-platform set so web matches native".
   - **Impact:** iOS screenshots won't match web glyph for glyph.
   - **Fix:** the same subset-font approach as finding 1 gives one set everywhere. It needs the owner's call on the icon family.
3. **[P2] JS tabs on iOS 26.** There is no Liquid Glass bar.
   - **Where:** `app/(tabs)/_layout.tsx`.
   - **Rule:** platform conformance (tribe-design §1 vs the iOS 26 native-tabs guidance).
   - **Impact:** the bar looks custom on iOS 26.
   - **Why:** this is deliberate. NativeTabs cannot host the Create action (REQ-11), and tabs never animate.
   - **Fix:** revisit when NativeTabs supports an action item.
4. **[P2] The Create sheet is a modal, not a draggable sheet.**
   - **Where:** `src/shell/create-sheet.tsx`.
   - **Rule:** tribe-design §6, drag to dismiss with a tap alternative.
   - **Impact:** no swipe-down dismissal. Close, Escape, Back and a scrim tap all work.
   - **Fix:** add drag-to-dismiss with gesture-handler, a spring of {300, 0.8} with velocity, and dismissal at min(64 px, 15 % of the height). Do it when the first real composer lands (Tribe 13+).
   - At 1280 the sheet is bottom-anchored at 560 px; a centred dialog may fit desktop better.
   - Since iteration 4, the sheet scrolls when the viewport is short and only the sheet slides (the scrim fades). This finding stays P2 only because drag-to-dismiss is missing.
5. **[P3, fixed after testing iteration 4]** Focus ring after pointer open. The ring and the focus move now follow keyboard input only (`src/shell/input-modality.ts`).
6. **[P3] Tribes icon weight.** `diversity_3` reads heavier than the other outline glyphs.
   - **Fix:** choose a lighter glyph, or draw a bespoke Tribe mark with the woven-thread motif, when Tribe identity lands (Tribe 30s).

**Single biggest fix:** subset the icon font, or move to one SVG set. That resolves findings 1 and 2 together.

## Slop scan (tribe-design §10): no hits
- **Colour:** no violet or indigo, no gradients, glows or coloured shadows.
- **Type:** weights are 400/500 only; no tracked caps, eyebrows or italics.
- **Structure and detail:** no cards in cards; no uniform 16 px radius (controls 8, stamp 4, sheet 14, pills 999); no emoji; one icon set per platform.
- **Copy:** no exclamation marks, no trailing periods, no hype words, no invented numbers. "12 Tribes" is a product fact from `DESIGN.md`, not a metric.
- **Accent use** (at most 2 per screen):
  - tabs: the selected tab only
  - not-available: the button only
  - sheet: the focus ring only (a state)

## Animation check
| Thing | Justified | Timing | Reduced motion |
|---|---|---|---|
| Press scale (0.97, icons 0.92) | yes | 120 ms ease-out, transform only | n/a |
| Sheet | yes | the sheet slides in (300 ms, `cubic-bezier(.32,.72,0,1)`); the scrim fades; exit is a platform fade | fade only |

There are no tab or theme animations. Not verified on device: interruptibility, and exit being faster than entry.
