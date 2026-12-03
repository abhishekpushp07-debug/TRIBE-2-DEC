# Web mirror 1: Tribe on the web (React), matching Expo through Tribe 8

> **Status, corrected 2026-12-03 16:50 UTC: BUILT (web iteration 1), independent verification OPEN.**
> - **What happened:** `e1_web_frontend_dev` built this between 15:47 and 16:13 UTC in 8 pocket commits (`a15f151` … `2810148`), all inside `/app/frontend`. The run was cut off by the owner's pause before it sent its final report. Its own notes are in `/app/memory/web/iteration_1.md` and `commit_log.md`; evidence is in `/app/docs/evidence/web/phase-8w/`.
> - **Decision:** kept (D-31) rather than reverted. It is isolated, it matches the plan's intent (F-44), and it is what the owner sees at the main preview URL and, after the next deploy, on billpe.ai.
> - **Own measurements:**
>   - Q-1: median 110 ms unthrottled, 2970 ms on throttled 3G. The Must is unthrottled; record the throttled number.
>   - Q-2: about 132 KB gzip.
>   - Q-3: 0 serious across 50 scans.
>   - Q-7: 0 breaks in 90 checks.
>   - JRN-7, JRN-8 and JRN-12 passed.
> - **Open:**
>   - Q-5 parity shows 8 of 26 screens differing (colleges, tribes, connections and create-sheet, in light and dark). The Expo text dump starts with the Home screen's words, so this looks like a harness artifact (Expo web keeps hidden tabs mounted). That is unproven until the independent tester checks it visually.
>   - Backend-contract item: once the 15-minute access cookie expires, a full reload can't refresh, because the CSRF token is held only in memory, so the person sees Welcome. That goes to Tribe 9 (sessions II).

- **Phase version:** phase-8w
- **Goal:**
  - The main preview address and the live site (billpe.ai, tribe-campus.emergent.host) show the real Tribe app instead of the blank Emergent starter page.
  - The web app has the same screens, words, look and rules as the Expo app at T8-C3.
- **Why now (interpreted):**
  - The owner sees no screens on preview or on the live site, because `/app/frontend` is still the starter. Expo is only reachable at the separate `.expo.preview` address.
  - The plan is "mobile first, then web". Mirroring now, while there are only a handful of screens, keeps the two in step cheaply.
- **Source of truth:**
  - Screens and behaviour: the Expo app in `/app/mobile` (`app/`, `src/shell/`, `src/features/`, `src/design/`, `src/i18n/`, `src/flags/`).
  - Rules: `../DESIGN.md`, `../skills/tribe-design/SKILL.md`, `../skills/react-web/SKILL.md`, `../skills/ui-libraries/SKILL.md`, `../golden-rules.md`.
  - Phase 4, 5, 7 and 8 journeys describe the behaviour being mirrored.
- **Boundary:**
  - Only `/app/frontend/**` and its docs and evidence. Backend, `mobile/` and `server.py` are untouched.
  - Changes to the backend contract are out of scope; report them instead.
  - Commit one pocket at a time, each with its own freeze declaration. `frontend/yarn.lock` may now be committed inside this boundary.

## Functional requirements
- REQ-1 [always] The web app shall show exactly five bottom tabs on narrow screens: "Home · Colleges · Tribes · Connections · Create", with the same English and Hindi labels as Expo.
- REQ-2 [state] While the window is at least 1024 px wide, the system shall show the same five destinations as a left side rail. (interpreted)
- REQ-3 [event] When the person chooses Create, the system shall open the Create sheet as an overlay that returns to the same tab and scroll position on close.
- REQ-4 [unwanted] If Esc is pressed while the Create sheet is open, then the system shall close it and return focus to the Create control.
- REQ-5 [always] The web app shall use the Expo design tokens: same colour, type and spacing values, from one exported token source (no second hand-copied palette). (interpreted)
- REQ-6 [always] The web app shall use Lucide icons only, with the same icon-name map as `mobile/src/design/icons.ts`.
- REQ-7 [always] The web app shall support light, dark, English, Hindi and reduced motion, with the same switches as Expo.
- REQ-8 [always] The web app shall load `/api/v1/flags`, verify Ed25519 signatures with the same trusted-key rules as Expo (no `preview-1` trust in production builds), and fall back to built-in defaults when the payload is unsigned, stale (over 7 days) or future-dated.
- REQ-9 [optional] Where the identity flags are on, the system shall show Welcome, then email, the 6-digit code (paste and autofill), 18+, and Home, with the exact Expo copy.
- REQ-10 [optional] Where the identity flags are on, the system shall offer "Continue with Google" through Emergent-managed Google Auth, returning to a web auth-callback route.
- REQ-11 [always] Web sessions shall use the backend's HTTP-only cookie transport with the CSRF token; no token is stored in localStorage or sessionStorage.
- REQ-12 [event] When the person signs out from Profile, the system shall return to Welcome. Reloading the page shall keep them signed out.
- REQ-13 [unwanted] If the identity flags are off (production today), then the system shall show the five-tab app without any sign-in screen, exactly as Expo does.
- REQ-14 [optional] Where `aitools.link` is on, Profile shall show the Tools row, which opens the exact configured URL in a new tab with no referrer.
- REQ-15 [unwanted] If a route does not exist, then the system shall show the Expo-equivalent not-found screen with a way back to Home.
- REQ-16 [always] Search, Inbox and Profile shall exist as the same routes and empty states as Expo.

## Quality requirements
```
Q-1  Tag: Web.FirstRender
     Scale: ms from navigation to the five tabs visible, 390 px, production build, cold cache
     Meter: Playwright, 5 runs, median
     Must: 1500   Plan: 800 (estimate)
Q-2  Tag: Web.Bundle
     Scale: gzip KB of JS + CSS loaded for the first route
     Meter: build output + network log
     Must: 350    Plan: 200 (estimate)
Q-3  Tag: Web.Accessibility
     Scale: axe-core serious + critical violations across all routes, light and dark
     Meter: axe-core in Playwright
     Must: 0      Plan: 0
Q-4  Tag: Web.Contrast
     Scale: token pairs below the Expo contrast floor
     Meter: the same 44-pair check as Expo
     Must: 0      Plan: 0
Q-5  Tag: Web.Parity
     Scale: screens whose copy, order or icons differ from Expo at 390 px
     Meter: side-by-side screenshots, every route, light and dark
     Must: 0      Plan: 0
Q-6  Tag: Web.Security
     Scale: tokens, codes or session values readable from JS storage or logs
     Meter: inspect localStorage, sessionStorage, document.cookie and console during the sign-in journey
     Must: 0      Plan: 0
Q-7  Tag: Web.Devices
     Scale: layout breaks (overflow, clipped control, unreachable action) at 320, 390, 768, 1024 and 1440 px in Chromium, WebKit and Firefox
     Meter: Playwright
     Must: 0      Plan: 0
```
