# GALAXY GLASS: the Tribe design bible (lucid UI), complete

> **Owner's words (2026-12-07), verbatim:**
> - "Tribe teal me kyu rkhe ho transparent lucid UI rkho na shuru se. UI elements diye hue hai na?"
> - "Our platform has to be better than Instagram and YouTube in all senses … all the elements of frontend … Must be ultra lightning speed, ultra fast, ultra capable … The look should be amazing, and the look must be as beautiful as our galaxy."
>
> **Status:** this file **supersedes** `DESIGN.md` (paper, ink, ink-green #0E6E5C), the tribe-design rules "no purple, no gradients, no glow", and the ui-libraries verdicts "Magic UI / Glow border / Marquee / Bounce: not for Tribe" (D-150).
>
> **These old rules stay:**
> - the contrast floors;
> - reduced motion;
> - platform navigation patterns;
> - five screen states;
> - Hindi parity;
> - exact numbers over adjectives.
>
> Every screen in every phase is built **only** from the tokens and primitives defined here.

## 1. The owner's references (all of them; images 1 to 7 in `memory/product/research/sources/ui-inspiration-2026-12/`)

| # | File | What it is | How Tribe uses it |
|---|---|---|---|
| 1 | `01-liquid-glass-artifact.webp` | 10 full-screen phone themes on translucent "liquid glass" over rich backgrounds: **Unreel, Astra, Marea, Petal, Encore, Mirage, Somni, Pantry, Cutout, Pace**. One pill primary button ("Dive in"), large soft type, playful stickers. Workflow: give references, ask for 10 designs, build them, choose one | The **10-direction workflow** of P006 §2, seeded by these 10 names (§3) |
| 2 | `02-uiux-studio-36-interactions.webp` | 36 micro-interactions | All 36 are mapped to Tribe surfaces (§5) |
| 3 | `03-dark-mcp-dashboard.webp` | A near-black canvas, one hot orange accent, monospaced uppercase labels, bordered panels, dense readouts | **Staff and operator console** look (§7) |
| 4 | `04-sky-altitude-palette.webp` | The Sky altitude palette: 4 bands × 4 hex values | The colour foundation of the galaxy (§4) |
| 5 | `05-dark-data-dashboard.webp` | A deep navy canvas, cyan and green neon charts, radar, sparklines, event feed, particle field | **Creator insight** screens (§7) |
| 6 | `06-17-free-ui-tools-and-muse-ui-lab-36.webp` | 17 free GitHub UI tools, and the Muse UI Lab grid of 36 live components | The tool stack (§8) and the component kit (§6) |
| 7 | `07-advisor-method-not-ui.webp` | Claude Code's `/advisor` method (not UI) | The review method in the operating guide (an independent reviewer at plan, at a repeated error, and at done) |
| 8 | LiquidGlass, `https://liquidglass.onemorethink.dev` (open source, React and WebGL2, version 3.2): 4 screenshots from the owner (8 Dec 2026); then all 21 components viewed in light and dark, at rest and pressed | 21 glass controls, each with one physical behaviour (lens, swell, droplet, stretch, pour, unfold, rise, lean-in, wave) and its own "use it for / not for" rules. One renderer for all the glass, which stops when nothing moves; a plain look without WebGL2 or with reduced motion, never a blank box | The behaviour and the restraint of every Galaxy Glass control (§2A, D-193). Ideas only: no code, shader or asset is copied |
| 9 | A short video the owner shared (3 screenshots, 8 Dec 2026) | The same kind of controls: a switch knob that lands with a small spring overshoot, a tab indicator that stretches like liquid as it slides, a slider thumb that grows into a glass lens while held, "Continue →" that becomes "Done ✓" | §2A |

Rows 8 and 9 keep no image files: the screenshots show other people's posts and photos.

## 2. The look in one paragraph
- **The canvas:** Tribe is a night sky you can touch. Every screen rests on a **living galaxy**: a deep-space gradient with a slow nebula drift and a faint starfield (Skia).
- **The surfaces:** content floats on **lucid glass** that is transparent, frosted, softly lit at the top edge, with a 1 px light border. Glass carries the chrome: the tab bar, headers, sheets, cards and the player controls.
- **The content:** videos, covers and faces are the brightest things on screen.
- **Colour:** cool Sky blues for the interactive elements; warm Sunrise tones for human moments (a like, a celebration, a live badge).
- **Motion:** like weightless orbit, with springs, never bounces, and under 300 ms.
- **Type:** large, soft and confident, in English and Devanagari alike.
- **The signature only Tribe has:** **Orbit.** A creator's page shows their classes, series and club as three softly orbiting glass planets around their avatar.

## 2A. Liquid glass controls (D-193)
> **Owner's words (2026-12-08), verbatim:** "Glassy design elements aur bi diya hua hai. Sabko ache se dekhna . Fir decide krna lucid aesthetic UI kaisa ho. Appeling hona chiye aankhon ko sophisticated lage. Beautiful pretty"

**In one line:** the galaxy stays at the back, the content stays brightest, and every control in front is a piece of liquid glass with one physical behaviour, used sparingly (references 8 and 9).

**Three layers, back to front:**
1. **The galaxy** (§2): dim and slow; it is what the glass bends.
2. **The content:** videos, covers, faces and big numbers, on the galaxy or on a solid surface; never under moving glass.
3. **The controls:** floating liquid glass: the tab bar, header buttons, tabs, switches, sliders, the main action, menus and sheets.

**The material** (starting values, tuned and measured in P006; tokens from §4):
- the fill is `glass.tint`, frosted by a 24 dp live blur on the Full tier;
- the rim is 1 dp of `glass.border`, lit along the top by `glass.highlight`;
- one soft shadow: black at 35 %, 8 dp down, 32 dp blur;
- shapes: controls are full pills; cards and sheets have 24 dp corners; menus and popovers 16 dp;
- the lens magnifies what lies under it 1.2 times, with a 1 dp coloured fringe at its edge.

**One behaviour per control:**

| Behaviour | What the eye sees | Controls | Where in Tribe |
|---|---|---|---|
| Lens | The selection is a clear lens that magnifies what it passes | Tab bar, tabs, switch, slider, checkbox, slide to confirm | The bottom tab bar, feed and profile tabs, insight ranges (Day, Week, Month), settings, the player's scrubber and volume, slide to pay or unlock (the amount stays on the solid card above, §9) |
| Swell | The glass grows under the finger; related buttons swell as one body | Button, button group | The main action of a screen; the actions under a post (like, comment, share, save) |
| Droplet | A small part pinches off as a droplet and melts back in | Action button, the clear button of a field, search | Follow → Following ✓, Join → Joined ✓, Publish → Published ✓; the phone number and PIN fields of sign-in (OA-07); one search over people, classes, series and clubs |
| Grow out and back | A list or a panel grows out of its own button and goes back the same way | Select, menu, dropdown menu, popover | The language picker (English, हिन्दी), a post's ⋯ menu, report, a reminder time |
| Rise | A frosted pane rises over the dimmed page and keeps the focus | Dialog | Only a task the page must wait for: delete, rename, a choice that needs a sentence |
| Lean-in | The page leans towards where a toast appears, and a ripple runs out | Toast | Saved, posted, payment received, a message from someone |
| Pill to card | A pill grows into a card while the others make room | Accordion | Club rules, questions and answers, a class syllabus |
| Wheel | A reel of dates and times turns | Date reel | Schedule a live class, post later, book a class |
| Wave | A wave of colour turns the whole page | Sweep | Signed in; a paid class or series unlocked; onboarding finished. In Sunrise colours |
| Frost | A card blurs and tints what lies behind it; its rim bends it | Card | The mini-player, a club summary, creator insight tiles; only over the galaxy or cover art |
| Flow | One short word flows through a small lens | Badge | LIVE, NEW |

**Restraint (each one fails the design review, with §10):**
- one droplet action, one moving badge and one open list per screen;
- glass only where something lies behind it to bend; long text, forms and money facts sit on solid surfaces (§9);
- the wave only at its three moments; a toast only for news, never for every tap;
- one renderer draws all the glass of a screen and stops when nothing moves;
- a lens shows only while its control is held or moving, and counts as one of the 2 live blur layers of CLAUDE.md section 6;
- on the Static tier and with reduced motion every control keeps a plain look (tint, rim and shadow): never a blank box;
- motion: springs under 300 ms; a lens or a knob may land with one overshoot of at most 4 % of its travel; a second swing is a bounce (§2, C-018).

**Android build** (Compose; C-003 replaces §8's React Native rows):
- the lens: an AGSL shader through `RenderEffect`, Android 13 and later, Full tier only;
- the frost: a `RenderEffect` blur, Android 12 and later, over cropped regions only;
- older phones and the Static tier: tint, rim and shadow over a pre-rendered blurred galaxy;
- keyboard, focus and TalkBack come from the standard Compose components; the glass only draws them;
- candidate libraries, adopted only after a D1 check (licence, upkeep, size, 60 fps on the budget phone): `io.github.kyant0:backdrop` (Compose blur and liquid glass) and Haze by Chris Banes (Compose blur).

**The 10 directions of §3 stay.** They now differ in galaxy, colour and type, share these controls, and are still scored on real phones (CLAUDE.md section 6).

## 3. The 10 directions (P006 §2D–2F), seeded by the owner's Liquid Glass themes
All 10 are rendered on the same 5 screens (Home, Sign-in, Class page, Drama player, Club page), in dark and light, English and Hindi. Each is scored on:
- beauty;
- WCAG AA on glass over the worst-case galaxy region;
- fps cost;
- bundle cost;
- Hindi typography;
- distinctness.

| Seed | Tribe direction | Galaxy character |
|---|---|---|
| **Astra** | *Astra Tribe* (the favourite to beat) | Deep indigo space, a cyan-blue nebula, crisp stars |
| Marea | *Tidal Nebula* | Ocean-blue nebula, slow wave drift |
| Mirage | *Dune Aurora* | A warm Sunrise horizon under violet space |
| Somni | *Night Calm* | Near-black, very low motion, best for battery |
| Encore | *Stage Light* | Spotlight cones for the live and drama moments |
| Unreel | *Film Grain* | Cinematic grain, suited to micro-drama |
| Petal | *Bloom* | Soft pink-lilac nebula (Sunrise and Cloud Line) |
| Pantry | *Warm Studio* | Cozy warm glass, suited to classes |
| Cutout | *Sticker Galaxy* | Playful stickers on glass, for campus moments |
| Pace | *Velocity* | Streaked stars, an energetic feel |

The highest score wins and is recorded (D-150). **The owner may override at a visit (V-52).**

## 4. Colour: Sky altitude palette → galaxy tokens
**The owner's palette (exact hex values):**

| Band | Colours |
|---|---|
| Sunrise (0 m) | #FEE2CE, #FDD2C7, #FCA3A4, #E78DA5 |
| Cloud Line (2 km) | #B7E3FB, #ABE0FD, #B7CAFA, #E4C3EA |
| Cruising (11 km) | #64C5FC, #59BEFD, #489EF4, #3A86EB |
| Stratosphere (50 km) | #6F96F0, #6280EC, #626ACE, #485487 |

**Galaxy extension:** starting values only. P006 §2G finalises them, and the contrast lint validates every one.

| Token | Value | Role |
|---|---|---|
| `space.void` | #05060F | The deepest background |
| `space.deep` | #0A0D24 | The base gradient stop |
| `space.nebula` | #1B1F4B | The nebula body |
| `space.strato` | #485487 → #626ACE | The upper nebula (Stratosphere) |
| `accent.primary` | #59BEFD (Cruising) | Primary actions, focus, progress |
| `accent.primaryStrong` | #3A86EB | Pressed and selected |
| `accent.warm` | #FCA3A4 / #E78DA5 (Sunrise) | Like, celebrate, live |
| `glass.tint` | #B7CAFA at 8–14 % (Cloud Line) | The glass fill |
| `glass.border` | #FFFFFF at 18–24 % | The 1 px glass edge |
| `glass.highlight` | #FFFFFF at 30 % → 0 % | Top-edge light |
| `text.star` | #F5F7FF | Primary text on space and glass |
| `text.muted` | #B7C3E8 | Secondary text (contrast-checked) |

**The light theme, "Daylight Sky":**
- Cloud Line plus Cruising on a pale sky (#F4F8FF);
- glass is white at 55–70 %;
- the text is #0A0D24.

**Rules:**
- Purples, gradients and glow are **allowed** now.
- At most **2 accent colours per screen**.
- Never place text directly on the moving galaxy without a glass or scrim.
- Body text is 4.5:1 or better; large text 3:1 or better, against the worst-case region.

## 5. All 36 micro-interactions (reference 2) and where each lives
Every one is a Reanimated 4 worklet, under 300 ms, honours reduced motion, and gives tap feedback within 100 ms.

| # | Interaction | Tribe surface (feature) |
|---|---|---|
| 1 | Pulse Dots | the "LIVE" badge on live classes and members' live (D10, D11, F06); urgent cases (G03, G08) |
| 2 | Star Rating | class reviews (D24); peer feedback (D20); instructor rating display (D02) |
| 3 | Pull Cord | the playful theme toggle in Settings (A11) |
| 4 | Theme Switch | dark, light and system theme (A11) |
| 5 | Alignment | caption and transcript layout control in the studio (B10) |
| 6 | Arc Breath | the "processing your video" state (B07, B08) |
| 7 | Breath Rings | reconnecting (A12, D15); equipment check (D09); packaging progress (B08) |
| 8 | Stories | Home rails for new episodes, classes and club drops (A07, E03, E09) |
| 9 | Segmented | Recorded or Live; Day, Week or Month timetables (D05, D22, F07); captions (B10); calendars (E04) |
| 10 | Mini Player | keep watching while browsing (A07, B05, B09, D17, E07) |
| 11 | Tab Bar | the main navigation: Home, Classes, Drama, Club, Library (A07) |
| 12 | Tilt Card | course covers, series posters, creator cards (A01, A06, B11, D02, E01, E06, E09, F03) |
| 13 | Upload | resumable upload progress (B03, B04, D18, D19) |
| 14 | Text Reveal | trailers and hooks (E06, E09); spoiler reveal (E04); guest cover (A01); rules (G01); captions (B10) |
| 15 | Radar | search "finding" (A08); insight radars (E11, F10, G20) |
| 16 | Wave Bars | mic level in the live room (D09, D10, F06); music (B12) |
| 17 | Cover Flow | episodes and chapters (C03, D17, E02); carousels (B03); club posts (F04); covers (B11) |
| 18 | Magnetic | the primary "Unlock", "Join" and "Enrol" buttons (C02, C03, C04, D07, E05, E10, F03, F05) |
| 19 | Cart Badge | the "new in your Library" badge after a purchase or restore (C05) |
| 20 | Swipe Actions | Library rows, drafts, notifications, sessions, comments, moderation (A09, A10, B01, B14, D14, D18, F08, G09, G14, G24) |
| 21 | Face ID | biometric confirmation (Android BiometricPrompt) before payment, payout and session changes (C04, C09, G13, G14) |
| 22 | Ring Dots | live presence and viewers (D10, D11, F06) |
| 23 | Toast | every confirmation (saved, enrolled, receipt, posted), with en and hi copy |
| 24 | Message | class Q&A (D12), club channels (F02), comments (F08), support (G17), appeals (G05), financial help (C15) |
| 25 | Breath Orb | "class starts soon" and waiting rooms (D08, D22); benefits drops (F07) |
| 26 | Quantity | batch seats (D05); seats left (D06) |
| 27 | Skeleton | every loading state, on glass (all features) |
| 28 | Plan Picker | club tiers (F01, F03); season pass or single unlock (C03, E05); renewals (C07); creator-mode plan (A05) |
| 29 | Orbit | **the signature:** the creator constellation (A06, D02, F03) |
| 30 | Heartbeat | live connection quality (D15) |
| 31 | Elastic Slider | video scrubber and speed (B05, B06, B09, D17, E07) |
| 32 | Morph | play and pause, lock to unlock, plus to create, button states (A02, B01, B06, B09, C06, E05, E07, E10, F05) |
| 33 | Bulge Volume | player volume (B06, B09) |
| 34 | Like | episodes, club posts and Q&A upvotes, with a count (B05, E07, F04, F08, D12) |
| 35 | Step Track | sign-up, creator mode, checkout, payout, refund, dispute, report, appeal, publishing (A02, A03, A05, B13, C01, C04, C09–C11, D03, D19, E01, F01, G02, G05, G06, G11–G13, G24) |
| 36 | Notch Slider | price setting in steps (C02, D03, F01); spending limits (C14) |

## 6. The Muse UI Lab 36 (reference 6) and where each lives
- **Design-system page** (preview-only, P006 §2W): A11y Check, Type Pairing, Icon Grid, Color Tokens, Button States, Focus Ring, Utility Classes (web later), Cross-Browser (web later).
- **App components:**
  - Confirm Dialog: destructive or irreversible actions;
  - Switch: privacy, quiet hours, controls;
  - Value Slider: limits and timetables;
  - Avatar Stack: members, attendees;
  - Tab Rail: Library, Studio sections;
  - Pagination: onboarding only;
  - Glow Border: an unlocked item, a selected cover, a certificate, the focus ring on the galaxy (sparingly);
  - Count Up: earnings, seats left, completion;
  - Layout Swap: grid or list, and the board versus the speaker (D13);
  - Alert Badge: notifications, channels, alerts;
  - Toast Stack: queued confirmations;
  - Drag to Sort: curriculum, episodes, saves;
  - Checkout Steps: C04, D07, F05;
  - Smart Tooltip: first-run hints, spoilers;
  - Kanban Move: the staff case queue (G02, G04);
  - Dropdown: filters;
  - Quick Search: A08, G17;
  - Checklist: creator readiness, equipment, review;
  - Swipe Deck: next episode, quizzes, club posts;
  - Progress Ring: uploads, completion, exports;
  - Accordion: receipts, statements, rules, FAQs;
  - Marquee: the live ticker and incident banner only (G21, D11);
  - Spring Card: poster press;
  - Click-through: the first-run tour (A07).
- **Charts** (creator insight and staff): Bar Chart, Line Chart, Donut Chart, using `victory-native` (Skia).
- **Bounce Loader:** celebrations only (course completion), never as a loading state.

## 7. The two dashboard looks
- **Creator insight (reference 5):**
  - deep navy glass panels on the galaxy;
  - cyan and green data ink;
  - sparklines, radar, an event feed;
  - a faint particle field.
  - Used by: B15, C08, C13, D21, E11, F10.
- **Staff and operator console (reference 3):**
  - near-black, one hot accent;
  - monospaced uppercase labels;
  - bordered panels, dense readouts;
  - no galaxy motion (a calm, work surface).
  - Used by: C12, D14 (moderator panel), E08, F09, G03, G04, G08, G15, G16, G18–G20, G22, G23.

## 8. The engineering recipe (Android-first, world-best 2026)

| Need | Choice | Rule |
|---|---|---|
| Glass blur | `expo-blur` BlurView | On Android 12+ use `experimentalBlurMethod="dimezisBlurViewSdk31Plus"` with `blurReductionFactor={4}`, over **cropped regions only** (headers, tab bar, sheets, cards). Never blur the full screen. Below SDK 31 or on low RAM, use a tinted, non-blurred glass |
| Galaxy | `@shopify/react-native-skia` | A nebula and starfield shader with a slow drift, capped at 30 fps for the backdrop. It pauses when the screen is hidden or the app is in the background. Reduced motion or a low tier gets a static pre-rendered image |
| Motion | Reanimated 4 (worklets on the UI thread) + Moti | Springs (damping 18–22), under 300 ms, never on the JS thread |
| Gestures | react-native-gesture-handler | Swipe actions, sheets, scrubbers |
| Lists | FlashList v2 | Virtualised; glass headers stay static while the content scrolls |
| Images | expo-image | Memory and disk cache, blurhash placeholders |
| Video | expo-video (HLS) | One active player, with the next one preloaded (Instagram and YouTube pattern) |
| Icons | lucide-react-native | One outline set, a 22 px base, one stroke rule |
| Charts | victory-native (Skia) | Insight and staff only |
| Toasts | sonner-native | One API; en and hi copy from i18n |
| Carousels | react-native-reanimated-carousel | Cover Flow and galleries |
| Haptics | expo-haptics | A map per interaction (selection, success, warning) |
| Biometric | expo-local-authentication | The Face ID interaction (Android BiometricPrompt) |
| Fonts | A display face (OFL licence) + Noto Sans + Noto Sans Devanagari | Hindi line height 1.5× or more; no faux bold |

**Device tiers:** decided once at start-up from RAM, SDK level and refresh rate.
- **Full:** live galaxy plus blur.
- **Lite:** static galaxy plus blur on the headers only.
- **Static:** a static image plus tinted glass.

**Budgets** on a ₹10–15k Android:
- 60 fps scroll;
- tap feedback under 100 ms;
- animations under 300 ms;
- a cold start within the P006 budget;
- the design layer adds 350 KB or less to the bundle (measured).

## 9. Where glass is allowed and where it is not
- **Glass:** the tab bar, headers, bottom sheets, cards, the player chrome, the unlock wall, toasts, chips.
- **Solid (for trust and legibility):**
  - payment confirmation and receipts, which use a solid glass with 92 % or more opacity;
  - legal text, statements and staff consoles;
  - error states that carry money facts.
- **The video frame** always sits full-bleed and above the galaxy, never under glass.

## 10. Anti-patterns (each one fails the design review)
- full-screen live blur;
- text on the moving galaxy without a scrim;
- more than 2 accents on a screen;
- glow on every element (glow is only for live, unlocked, selected and focus);
- bounce as a loading state;
- motion that ignores reduced motion;
- a raw hex value in a screen (tokens only);
- a Hindi string that is clipped;
- glass on a payment number.

## 11. How the phases use this
- **P006 §2** builds the whole system: the 10 directions, the tokens, the primitives, the interactions, the tiers, the lints and the design page.
- **Every feature phase's pockets R and S** build screens **only** from these primitives, plus the elements mapped to that feature in §5–§7. The phase header lists them.
- **Every gate** runs a design sweep:
  - design-review score;
  - the contrast lint;
  - the fps and tap budgets;
  - en and hi screenshots in dark and light, across the full, lite and static tiers.
