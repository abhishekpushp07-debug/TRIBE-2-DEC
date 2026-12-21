# P006-A.2C · Home source baseline at c26a9f0

**Scope.** Source inspection only. The shell is native Compose. This revision
has no tracked Android screenshot set. The earlier Expo images describe a
different implementation. No renderer or device was used for this note.
The visual score and all timing scores remain open.

Source paths below are relative to `apps/android/app/src/main/`.
Kotlin references are in `kotlin/dev/tribe/app/shell/`.

| Area | What the source establishes | What remains to verify |
|---|---|---|
| Hierarchy | Home.kt lines 45–89 put the brand and language control before an optional offline message and the state panel. The header wraps and the column scrolls. | Inspect the reading order and relative prominence on a small phone, including the wrapped header. |
| States | Home.kt lines 93–124 cover loading, empty with Orbit, ready with data, a translated failure and optional retry, and access changed. | Render all five states. Add a long ready title, offline and a retry case. Confirm focus survives a state change. |
| Contrast | Galaxy.kt lines 17–46 set the static radial sky and 84 stars. Home.kt lines 94–103 draw Deep at 85%, then a 12% Cloud tint and a 22% white rim. | Check text at the brightest composited location. The brand and offline copy sit directly on the static sky and need fresh checks before any sky moves. |
| Type | Home.kt lines 127–147 use 26/36 sp for the title and 16/26 sp for detail. Hindi strings live in res/values-hi/strings.xml. | The title's 36 sp is below §8's 39 sp target at 26 sp. Inspect joined Hindi glyphs at normal, 130% and 200% scale. Defer restyling to the shell rollout. |
| Controls | Home.kt lines 150–167 give the language and retry actions a 48 dp minimum, button role and one spoken label. State and offline updates request polite announcements. | Check TalkBack traversal, activation, announcement count and native Back. |
| Motion | Galaxy.kt draws a seeded sky and an orbit illustration. These draw functions have no animation loop. | Inspect reduced motion, press response, scroll frame timing and cold launch on physical phones. |

## Completing the baseline

Use the native audit in `memory/product/skills/design-review/SKILL.md`, applying
C-003, C-127 and D-218. Keep dark English and Hindi captures in the screen's
test folder. Use the comparison sizes in `specs/P006-2/spec.md` and also
inspect split widths of 240–280 dp from `specs/P006-1/plan.md`.
Record the revision, renderer, density, size, locale, font scale and state
for each image. Distinguish normal text, large text and actual device runs.

Review beauty, hierarchy, contrast, motion and frame rate explicitly.
Then score accessibility, performance, theming, platform conformance and
adaptivity from 0 to 4 each. Leave unobserved dimensions unscored.
The design-review threshold is at least 16/20 with zero P0 or P1 findings.
Phone evidence is separate under Rule 92. No baseline pass has been awarded.
