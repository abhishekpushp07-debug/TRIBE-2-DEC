# Galaxy Glass · What to carry forward

[Rules for new Android screens](galaxy-glass.md)

**Astra Tribe leads the static comparison.** Its blue glow frames the
cover without crossing the membership price or the player controls. The
episode fits beside the heart on one line in both scripts at 320 dp.
Keep Velocity as the compact type alternative and Tidal for its
distinctive waves. No release direction has won. The 48-hour owner
override period begins with the documented final choice.

[Feed in Hindi](../apps/android/app/src/test/screenshots/feed/astra-hi-small.png) ·
[Feed in English](../apps/android/app/src/test/screenshots/feed/astra-en-small.png) ·
[All 200 views and the two menus](../reports/P006-2.md)

## Comparison at normal text size

Every row has five screens in the dark theme at 320 × 640 and 412 × 915 dp
in English and Hindi. The 20 images per row were checked for unique case,
size and file content. Visual review used the compact Feed in both languages,
Class and Club in both languages and a sample of
Player and price views. Line counts below refer to the compact Feed title
only. All three entries remained visible in the sample. A two-line title
is allowed. A single word left on its own makes the layout less balanced.

Beauty and distinction are judgments on a five-point scale. Beauty describes
the balance between the sky, artwork and action. Distinction asks how easy
it is to recognize a design through the cards without reading its label.
Five is strongest. The contrast column gives the lowest modeled ratio
across the four text pairings below. A dash means unmeasured.

| Direction | Min contrast | Hindi lines | English lines | Dark views | Beauty | Distinction | Budget 60 fps | Tap <100 ms | Added KB |
|---|---:|---:|---:|---:|---:|---:|---|---|---|
| Astra Tribe | 5.04 | 1 | 1 | 20 | 5 | 5 | — | — | — |
| Tidal Nebula | 5.73 | 1 | 2 | 20 | 4 | 5 | — | — | — |
| Dune Aurora | 4.80 | 1 | 2 | 20 | 4 | 3 | — | — | — |
| Night Calm | 6.00 | 1 | 1 | 20 | 4 | 3 | — | — | — |
| Stage Light | 5.04 | 1 | 2 | 20 | 3 | 5 | — | — | — |
| Film Grain | 5.73 | 1 | 1 | 20 | 3 | 2 | — | — | — |
| Bloom | 4.80 | 1 | 2 | 20 | 4 | 3 | — | — | — |
| Warm Studio | 5.31 | 1 | 1 | 20 | 4 | 3 | — | — | — |
| Sticker Galaxy | 5.04 | 1 | 2 | 20 | 3 | 4 | — | — | — |
| Velocity | 5.84 | 1 | 1 | 20 | 4 | 4 | — | — | — |

## What changed the ranking

Astra keeps the Hindi headline prominent without crowding the heart.
Velocity gives it even more clearance, but some trails meet the card edges.
The waves in Tidal frame the record and planets well. They nearly disappear
under the full-width player. Its lighter Hindi heading loses emphasis
next to bold card titles. The unfilled lesson segments use the faint card rim
in the first set. The [updated outlines](../evidence/P006-2/segment-captures.log)
now distinguish pending lessons by shape in all ten directions.

Dune and Bloom complement the sunset. Their strongest color falls behind
the cards. Warm Studio keeps the stronger text hierarchy while its glow
is harder to recognize. Night gives the picture priority and the best
modeled contrast. Film looks similar to Night on the small display.
Stage puts the largest title closest to the heart and the beams draw
attention from the cover. In Sticker, a ring peeks out beside progress
and the price strip. Keep those edges clear in the next pass.

## Reading the evidence

[Panel calculations](../evidence/P006-2/panel-contrast.log) use the
[palette and directions](../apps/android/app/src/debug/kotlin/dev/tribe/app/glass/Direction.kt).
Composite Deep at 88% over white, then Cloud at the direction's fill
opacity. Round each background channel up to the next 8-bit sRGB value
after each step. Compute WCAG relative luminance, then divide the lighter
luminance plus 0.05 by the darker plus 0.05. Compare Muted, Star and the
action text on this panel and Deep ink on the solid action pill. All four
pairs clear 4.5 to 1. This is a conservative text model. It does not
certify focus borders, animated states or future live layers.

The [200% text check](../evidence/P006-2/large-text.log) covers Astra only.
The [price check](../evidence/P006-2/price-text.log) retains the Hindi glyph
overhang measurement. Font selection and real TalkBack checks remain open.

For the final decision, measure frame rate and tap feedback on the three
[benchmark phones](../benchmarks/devices.md), and compare the selected
implementation with the same release build without it. The design layer
has a 350 KB budget. A debug APK with ten directions cannot establish that
cost. Repeat the visual review on phones. Keep Static until each enabled
quality level has a measured 60 fps result.

## Run the Android contrast check

Run `make android-contrast` from the repository root with the Android SDK
and JDK configured. This uses the app's pinned Gradle wrapper and only the
two contrast test classes. With a populated dependency cache, the equivalent
offline command from `apps/android` is

```sh
./gradlew --offline :app:testDebugUnitTest --tests dev.tribe.app.glass.ContrastTest --tests dev.tribe.app.glass.DirectionTest
```

The [Android checks](../evidence/P006-2/contrast.log) use Compose colours
from the current build. They cover dark and bright scrims and cards,
the tinted guide and selected row, the solid sheet, primary button,
lesson marks and selection outline. They include the Club label, the
limiting pair in the table. The table remains the original four-pair
estimate. The test also uses the alpha values stored by Compose.

A failure gives the direction, role, surface, observed ratio and floor.
Root verification runs this check after the gate. The
[wiring evidence](../evidence/P006-2/contrast-make.log) covers the
standalone Android run and the exit status in an isolated verification
fixture. New material or foreground roles need a matching pair before
use. This check covers static comparison tokens. Inspect pixels separately.
