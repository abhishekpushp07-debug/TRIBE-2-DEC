---
name: design-review
description: Use when judging whether a built Tribe screen or flow looks native, crafted and human-made: after a UI phase, before sign-off, or when something "looks AI-made". Produces scored, prioritized findings, not edits.
---

# Design review for Tribe

Sources: impeccable audit.native (5 dimensions, 0-4), deslop slop-checklist, MengTo audit-ai-design-slop,
open-design critique, emilkowalski review-animations. Rules being checked: tribe-design.

## 1. Inputs (state them; everything not inspected is "unknown")
- Screenshots at 390x844 (mobile web preview) and, for web, 1440x900. Light and dark. States: loading, empty, error, content, long data.
- Say which device produced the evidence. Feel (gestures, haptics, scroll at 120Hz) needs real hardware, so mark it unverified otherwise.

## 2. Native audit: score each 0-4
| Dimension | Checks |
|---|---|
| Accessibility | labels/roles on controls, focus order, 130% text scaling, targets >= 44pt/48dp, reduced motion, contrast both themes |
| Performance | virtualized lists, no jank in scroll/gesture paths, thumbnails not full images, no wasted re-renders, fast first screen |
| Theming | tokens not raw hex, dark mode first-class, one accent, no off-platform materials |
| Platform conformance | system back works, safe areas, tab bar = sections, native sheets/menus/switches, one icon set, no web-shaped controls |
| Adaptivity | keyboard never hides inputs, landscape and tablet don't break, web layout at 1024+ uses the width |
Bands (total /20): 18-20 excellent · 14-17 good · 10-13 acceptable · 6-9 poor · 0-5 critical. **Bar for Tribe sign-off: >= 16, no P0/P1.**
Start with the verdict: does this read as a native app or a ported website?

## 3. Slop scan (any hit = finding)
- **Colour:** violet/indigo, gradient text, glows, coloured shadows, radial washes, cream-by-reflex, grey text on colour.
- **Type:** tracked caps labels, eyebrows, one italic/colour word in a heading, 700-900 weights, negative tracking on small text, unformatted numbers.
- **Structure:** cards in cards, identical card grids, side-tab borders, hero-metric triptych, 01/02/03 non-sequences, everything centred.
- **Detail:** emoji icons, mixed icon sets, uniform 16px radius, border + wide shadow, decorative dots, "New ✨" badges.
- **Motion:** looping pulses, fade-in on everything, ease-in, > 300ms UI motion, scale(0) entrances, animated layout props, no reduced motion.
- **Copy:** exclamation marks, greetings, hype words, trailing periods on labels, invented numbers or activity, the same message repeated across slots.
- **States:** missing empty/error/loading, "empty" flashing during load, drafts lost on failure.
- **Template test:** rename the app. Does it still fit? Then it lacks direction.

## 4. Animation check (per moving thing)
Justified? · frequency-appropriate? · ease-out / spring? · < 300ms? · origin at trigger? · interruptible? · transform/opacity only? ·
reduced-motion variant? · exit faster than enter? · consistent with the rest?
Remedy order: delete, shorten, fix easing, fix origin, make interruptible, GPU-only, asymmetric, then polish.

## 5. Report (5-8 findings, grouped by root cause)
- For each finding: `[P0-P3] name — screen/file:line — rule broken (tribe-design §) — user impact — exact fix (values)`.
- P0 blocks a task · P1 platform or a11y violation, fix before sign-off · P2 annoyance · P3 polish. Keep P3s few.
- Apply the removal test to decoration: what job does it do? If none, delete it.
- End with the single biggest fix, then the score table, then what was not verified.
- The review documents; it does not edit. Fixes go to the builder as a targeted list. Re-review only the fixed items.
