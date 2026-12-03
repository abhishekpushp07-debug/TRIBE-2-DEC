# Tribe 4 · P7 · Create sheet finishing

Labels: **observed** = Playwright mouse drags on the Expo web preview at 390 × 844, 2026-12-03 (UTC). **Unverified** = needs a real device (touch feel); listed in `rulings-and-human-checks.md`.

## Drag to dismiss (tribe-design §6)
**Implementation** (`mobile/src/shell/create-sheet.tsx`):
- `usePanGesture` (react-native-gesture-handler v3) on the grabber and header (`create-sheet-handle`). The list keeps its own scroll.
- The drag value is a Reanimated shared value applied as `translateY`:
  - **Downward:** 1:1, no easing.
  - **Upward:** rubber-bands to at most 32 px.
- **On release, it dismisses when either holds:**
  - the drag is past `min(64 px, 15 % of the sheet height)` (`dismissThreshold`)
  - or a downward flick is faster than 500 px/s
- **Dismiss motion:** sheet spring `{duration 300, dampingRatio 0.8, + release velocity}`, clamped (no bounce on exit), then `onClose`.
- **Snap-back motion:** `{duration 400, dampingRatio 0.8, + release velocity}`.
- **Reduced motion:** no translate at all. The drag dims the sheet's opacity instead, and the same thresholds apply.
- **Unchanged:** Close (`create-sheet-close-button`), Escape and Android Back still close it, as the tap and keyboard alternatives.
- **Android:** the sheet sits in its own `GestureHandlerRootView` inside the Modal, as gesture-handler requires.

**Mouse-drag results [observed]:**

| Gesture | Result |
|---|---|
| Slow 30 px drag | sheet follows (21 px while held); on release it springs back to 0 and stays open |
| Slow 40 px drag (below the ~58 px threshold) | stays open |
| Slow 120 px drag | dismisses; URL stays `/colleges`; Colleges stays selected |
| Fast 40 px flick (577 px/s measured) | dismisses |
| Upward drag | stays open (rubber-band) |
| Reduced motion, 60 px drag | sheet moved 0 px, opacity 0.88 during the drag, stays open (below threshold) |
| Escape after a drag | still closes |

## Audience stamp
- 1 px `stampInk` border, radius 4, sentence case ("Campus" / "कैंपस"), **no rotation**.
- The ink is muted:
  - light `#2F4A42` → `#46625A` (6.0 on ground, 5.4 on sunken)
  - dark `#A7BDB5` → `#95AAA3` (7.6 on ground, 6.2 on sunken)
- The contrast test still shows 44 pairs, 0 below floor.
- The grabber is now `textMuted` at 45 % opacity, so it is visible in dark mode.

## Screenshots
All 54 in `screenshots/` were retaken after P6 (Lucide icons) and P7.
