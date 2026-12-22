# P006-2 · Galaxy Glass for Android

**Owner summary.** Ek hi dark theme rahegi. Pehle feed, player, class, club aur
payment screen ko das alag andaaz mein dekhenge. Har baar wahi demo content
Hindi aur English mein, chhote aur bade phone par dikhega. Paise nahi katenge.
Abhi design chuna nahi hai. Phone par speed naapna bhi baaki hai.

## 2A · References and scope

Use `memory/product/TRIBE-BUILD-GUIDE/phases/P006.md:47-69` for the sequence
and `memory/product/TRIBE-BUILD-GUIDE/GALAXY-GLASS.md` §§1–12 for the design.
The original direction is in `memory/product/TRIBE-BUILD-GUIDE/GUIDE.md:647-659`.
Apply `GODS-PLAN.md` Rules 7, 92 and 95 and `docs/CLAUDE-DETAIL.md:339-357`.
D-180 keeps the app and baseline profile modules. C-003 requires native Compose.
D-193 gives each control one behaviour. D-218 makes every background dark.
Use `plan/conflicts.md:66-76` for the rulings below and C-127 for old theme text.

The seven stored references were inspected in
`memory/product/research/sources/ui-inspiration-2026-12/`. The earlier notes
are in `memory/product/research/ui-inspiration-2026-12.md`.

| Reference | What carries into this unit |
|---|---|
| 01 | Compare ten complete directions using one prominent action and readable display type. |
| 02 | §5 maps 36 interactions. Keep 34. Pull Cord and Theme Switch have no role in one theme. |
| 03 | Staff and operator consoles use dense bordered panels, a near-black canvas, one hot accent and no drifting sky. |
| 04 | Keep all four Sky bands. The image and C-054 give #628DEC and #4854B7 for Stratosphere stops two and four. |
| 05 | Creator insights use deep navy, cyan and green charts, sparklines and a faint particle field. C-059 keeps both dashboard looks. |
| 06 | Use the Muse component map in §6 and one outline icon family. Assess native libraries separately. |
| 07 | This is review guidance. It supplies no screen artwork. |

References 8 and 9 live in §2A and D-193. The eleven clips are documented by
length and digest prefix in §1, then by surface, movement and fallback in §12.
Only the written observations were available for those sources. Keep other
products' captures, brands, shaders and code out of the app. Each §12 row
applies when its element appears. It does not add a new feature.
C-056 resolves the five-screen comparison in favour of paywall over sign-in.
Use actual Compose controls with offline fixtures in debug builds only.

## Work boundaries

Follow `plan/builder-checklist.md` and the review limits in
`plan/06-factory-plan.md:30-40`. Apply the R-f standard to ordinary mistakes,
including selecting the wrong locale, shipping demo resources or hiding an
unmeasured result behind a fallback. Record a failing test before code.
The source inspection in `evidence/P006-2/home-source.md` pins the baseline.
`specs/P006-2/directions.md` gives ten proposals for comparison. Research,
rendered evidence, phone measurements and the scorecard remain open.
