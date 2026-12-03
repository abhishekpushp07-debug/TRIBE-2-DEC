# Tribe 4 — Original design system and five-tab shell

- **Phase version:** phase-4
- **Overall goal:** Give Tribe its own look and its fixed navigation **before** any feature arrives:
  - one canonical design-token system (light and dark)
  - the five bottom tabs in exact order
  - a Create sheet that keeps your place
  - a title bar with search, inbox and avatar
  - honest empty states, English + Hindi labels, and accessibility from day one
- **References:** `DESIGN.md` (direction), `skills/tribe-design/SKILL.md`, `skills/expo-engineering/SKILL.md`, `plan/tribe/pockets/tribe-004.md` (CS-145), `plan/tribe/10-roadmap-build-001-070.md#tribe-4`.
- **Source:** AR p.12, 59–60 (five buttons, DR P01, S31); PB p.10 (Phase B); EP-PROMPTS-02.

**Pockets, in order, one commit each:**
- **P0 · Dependency alignment:** Expo packages aligned to SDK 58's expected versions only. No SDK upgrade.
- **P1 · Baseline repairs:** type-check green, remove the start-screen URL log.
- **P2 · Design tokens and string table**
- **P3 · Five-tab shell, Create sheet, title bar (CS-145)**
- **P4 · States, accessibility, large screens**
- **P5 · Evidence and design review**

## Functional requirements

### P0–P1
- REQ-1 [event] When the dependency alignment finishes, the system shall report zero version mismatches in `expo-doctor` for the SDK 58 expected versions. The Expo SDK version stays exactly as at baseline.
- REQ-2 [event] When the type check runs on the mobile app, the system shall exit 0 with zero errors.
- REQ-3 [always] The system shall not print the backend URL or any environment value to the console on app start.

### P2 · Tokens and strings
- REQ-4 [always] The system shall define every colour, spacing, radius, type, motion and hairline value once, in `mobile/src/design/`, for both light and dark themes, as given in `DESIGN.md` and tribe-design §3–5.
- REQ-5 [always] The system shall use only tokens in components. A literal colour hex in any screen or component file fails the lint check.
- REQ-6 [always] The system shall meet a contrast ratio of at least 4.5:1 for every body-text/background token pair, and at least 3:1 for large text and icons, in both themes. A unit test enforces this.
- REQ-7 [always] The system shall read every user-facing string from one canonical string table, keyed once, with English and Hindi values for the five tab labels and core action labels.
- REQ-8 [event] When the device language is Hindi, the system shall show the Hindi labels. Any key missing in Hindi falls back to English.

### P3 · Shell (CS-145)
- REQ-9 [always] The system shall show exactly five bottom tabs, in this order: Home, Colleges, Tribes, Connections, Create. They come from one versioned navigation registry.
- REQ-10 [unwanted] If anything tries to register a sixth bottom tab, then the system shall refuse it in development with an error, and a unit test shall fail.
- REQ-11 [event] When the user taps Create, the system shall open a Create sheet over the current tab without changing the selected tab.
- REQ-12 [event] When the user dismisses the Create sheet, the system shall return to the same tab and scroll position.
- REQ-13 [always] The system shall show a title bar on each of the four destination tabs with a Search button, an Inbox button and an Avatar button, each with a 44×44 pt touch target.
- REQ-14 [event] When the user taps Search, Inbox or Avatar, the system shall open that screen as a stacked screen with a working back path to the tab it came from.
- REQ-15 [event] When the app opens from a deep link to a tab (`/home`, `/colleges`, `/tribes`, `/connections`) or to `/search`, `/inbox` or `/profile`, the system shall show that screen with a predictable back path, both on cold start and when the app is already running.
- REQ-16 [unwanted] If a deep link points to a route that does not exist or a tab that is switched off, then the system shall show a plain screen explaining that the page isn't available, with one action back to Home. It must not show a blank screen or a phantom tab.
- REQ-17 [event] When the Create sheet opens, the system shall list the five post types as rows: Post, Question, Event, Photo, Confession. Each shows the audience stamp "Campus" and a "Not available yet" state. No row creates content in this phase.

### P4 · States, accessibility, large screens
- REQ-18 [always] The system shall show an honest empty state on every destination tab and stacked screen: one icon, two lines (what's missing, what will be here), and no fake people, counts or content.
- REQ-19 [always] The system shall give every interactive element an accessibility label and role, in the active language.
- REQ-20 [event] When the font scale is set to 130%, the system shall show all tab labels, titles and empty-state text without clipping or overlap.
- REQ-21 [event] When reduced motion is on, the system shall open and close the Create sheet without translate or scale animation.
- REQ-22 [event] When the web viewport is at least 1024 px wide, the system shall show the five destinations as a side rail instead of the bottom bar, in the same order.
- REQ-23 [always] The system shall keep content inside safe areas and never hide the system back gesture or Android Back.

### P5 · Evidence
- REQ-24 [event] When the phase completes, the system shall save screenshots under `docs/evidence/tribe/phase-004/`:
  - each tab, the Create sheet and the not-available screen
  - light and dark themes, at 390 px and 1280 px widths
  - Hindi labels
- REQ-25 [event] When the phase completes, the system shall record the web bundle size, the time to first render on the preview, and a design review score per screen (tribe-design + design-review skills). Every screen must score at least 16/20 with no P0/P1 issue.
- REQ-26 [always] The system shall change files only in `mobile/` (`app/`, `src/design/`, `src/shell/`, `src/i18n/`, `src/theme.ts` repair, `package.json` and the lockfile for P0) and `docs/evidence/tribe/phase-004/`. Nothing changes in `backend/` or `frontend/`.

## Quality requirements
```
Q-1  Tag: Safety.Isolation
     Scale: count of changed files outside REQ-26
     Meter: git diff --name-only against the Tribe 3 final commit
     Must: 0
     Plan: 0
Q-2  Tag: Accessibility.Contrast
     Scale: count of token text/background pairs below 4.5:1 (body) or 3:1 (large/icons), both themes
     Meter: contrast unit test
     Must: 0
     Plan: 0
Q-3  Tag: Design.ReviewScore
     Scale: lowest design-review score across shell screens, out of 20
     Meter: design-review skill applied to the REQ-24 screenshots
     Must: 16
     Plan: 18
Q-4  Tag: Performance.FirstRender
     Scale: milliseconds from navigation start to first tab render on the web preview, median of 5 cold loads
     Meter: browser performance timing
     Must: 2500 ms (estimate)
     Plan: 1200 ms (estimate)
Q-5  Tag: Lightness.Bundle
     Scale: KB of the gzipped web JS bundle after this phase, compared with baseline
     Meter: expo export (web), gzip size
     Must: baseline + 250 KB (estimate)
     Plan: baseline + 120 KB (estimate)
Q-6  Tag: Correctness.Navigation
     Scale: count of phantom tabs, blank screens or broken back paths across all REQ-15/16 deep links, cold and warm
     Meter: browser checks
     Must: 0
     Plan: 0
```
