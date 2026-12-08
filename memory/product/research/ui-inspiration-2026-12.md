# UI inspiration from the owner (2026-12-04)

- **Status:** inspiration only. The owner wrote: "I'm not forcing you to do it right now."
- **Used by:** the dedicated UI phase (D-35, D-41). It is not used inside feature phases.
- **Files:** `sources/ui-inspiration-2026-12/01…05.webp`, saved from the owner's private uploads.

## 1. Liquid Glass Artifact (`01-liquid-glass-artifact.webp`)
- **The workflow it shows:** give Claude references, then ask for 10 designs, then build them as an artifact, then choose one.
- **What it shows:** 10 full-screen phone themes named Unreel, Astra, Marea, Petal, Encore, Mirage, Somni, Pantry, Cutout and Pace. They use translucent "liquid glass" surfaces over rich photographic or illustrated backgrounds, a single pill primary button ("Dive in"), large soft type and playful sticker elements.
- **Take for Tribe:**
  - Use this **workflow** for the UI phase: about 10 candidate directions, rendered as real screens, scored, then one chosen.
  - Use glass surfaces only where text contrast still passes WCAG AA.
  - Use sticker and playful accents for campus moments (events, confessions, tribes).

## 2. UI/UX Studio, 36 micro-interactions (`02-uiux-studio-36-interactions.webp`)
- **The grid shows:** Pulse Dots, Star Rating, Pull Cord, Theme Switch, Alignment, Arc Breath, Breath Rings, Stories, Segmented, Mini Player, Tab Bar, Tilt Card, Upload, Text Reveal, Radar, Wave Bars, Cover Flow, Magnetic, Cart Badge, Swipe Actions, Face ID, Ring Dots, Toast, Message, Breath Orb, Quantity, Skeleton, Plan Picker, Orbit, Heartbeat, Elastic Slider, Morph, Bulge Volume, Like, Step Track and Notch Slider.
- **Take for Tribe (this goes into the UI phase's interaction kit):**

  | Interaction | Where it goes in Tribe |
  |---|---|
  | Stories | Tribes and Home |
  | Like with count | Posts |
  | Swipe Actions | Inbox and Connections |
  | Skeleton | Every list's loading state, instead of spinners |
  | Toast | Saved and Posted confirmations |
  | Segmented | Day, Week and Month for events |
  | Tab Bar | The animated active tab |
  | Message | Chat bubbles |
  | Upload | The photo post |
  | Pulse and Ring Dots | Live status |

  - Every animation honours reduced motion and stays under 300 ms. Use the Reanimated 3 and Moti patterns from the `expo-engineering` and `ui-libraries` skills.

## 3. Dark terminal / MCP dashboard (`03-dark-mcp-dashboard.webp`)
- **What it shows:** a near-black canvas, one hot orange accent, monospaced uppercase labels, bordered panels and dense data readouts.
- **Take for Tribe:** **operator and ops surfaces only.** That means the future staff console, release and flags views, and the AItools operator pages. It is not for the student app.

## 4. Sky altitude palette (`04-sky-altitude-palette.webp`)
The posted caption calls it "one of the best colour palettes you'll ever see". It has four bands with exact hex values:

| Band | Colours |
|---|---|
| Sunrise (0 m) | #FEE2CE, #FDD2C7, #FCA3A4, #E78DA5 |
| Cloud Line (2 km) | #B7E3FB, #ABE0FD, #B7CAFA, #E4C3EA |
| Cruising (11 km) | #64C5FC, #59BEFD, #489EF4, #3A86EB |
| Stratosphere (50 km) | #6F96F0, #6280EC, #626ACE, #485487 |

- **Take for Tribe:** this is a strong candidate for the UI phase's colour system. Sky blues would be the primary colours, and Sunrise warmth would be the social accents (likes, celebrations).
- **Two conflicts with current rules, to settle at the UI phase:**
  - Stratosphere #626ACE and #485487 lean violet, which conflicts with the current tribe-design "no purple" rule.
  - Each band is a gradient, which conflicts with the "no gradients" rule.
- **Resolution path:** the UI phase reopens the tribe-design rules with this evidence (D-41). It keeps the contrast floors, whatever the palette.

## 5. Dark data dashboard (`05-dark-data-dashboard.webp`)
- **What it shows:** a deep navy canvas, cyan and green neon data viz, a radar chart, sparklines, an event feed and a particle field.
- **Take for Tribe:** creator and organiser insights (event RSVP analytics, Tribe growth) and the ops dashboards. It is not for the core feed.

## 6. 17 free UI tools and Muse UI Lab 36 (`06-17-free-ui-tools-and-muse-ui-lab-36.webp`)
- These are mapped in `skills/ui-libraries` and `try/GALAXY-GLASS.md` §6 and §8.

## 7. Advisor method (`07-advisor-method-not-ui.webp`)
- Not UI. It is the review method in `skills/ui-libraries` §3.

> **Now (D-150):** these references feed `try/GALAXY-GLASS.md`, the complete lucid-UI design bible. The "Take for Tribe" mappings above that point to parked features (events, confessions, chat, tribes) are superseded by GALAXY-GLASS §5.

## UI-phase intake checklist (when the UI phase starts)
1. Score every current screen with the `design-review` skill. That gives the baseline.
2. Produce about 10 directions, using this file plus the `tribe-design`, `ui-libraries` and `free-assets` skills. Each direction uses real Tribe screens (Home feed, a Tribe, an Event, a Profile, Chat) in light and dark, English and Hindi.
3. Score the directions on design-review, a11y and contrast, speed (bundle and fps), and how well they fit students. Pick one.
4. Re-tokenise once in `mobile/src/theme`, and regenerate the web from it. Never style screens one by one.
5. Target: smoother than Instagram on a ₹10–15k Android phone. That means 60 fps scroll, under 100 ms tap feedback and a cold start within budget.
