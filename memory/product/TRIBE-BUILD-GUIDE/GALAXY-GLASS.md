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
| 2 | `02-uiux-studio-36-interactions.webp` | 36 micro-interactions | All 36 are mapped to Tribe surfaces (§5); since D-218, 34 are used (3 Pull Cord and 4 Theme Switch were theme controls) |
| 3 | `03-dark-mcp-dashboard.webp` | A near-black canvas, one hot orange accent, monospaced uppercase labels, bordered panels, dense readouts | **Staff and operator console** look (§7) |
| 4 | `04-sky-altitude-palette.webp` | The Sky altitude palette: 4 bands × 4 hex values | The colour foundation of the galaxy (§4) |
| 5 | `05-dark-data-dashboard.webp` | A deep navy canvas, cyan and green neon charts, radar, sparklines, event feed, particle field | **Creator insight** screens (§7) |
| 6 | `06-17-free-ui-tools-and-muse-ui-lab-36.webp` | 17 free GitHub UI tools, and the Muse UI Lab grid of 36 live components | The tool stack (§8) and the component kit (§6) |
| 7 | `07-advisor-method-not-ui.webp` | Claude Code's `/advisor` method (not UI) | The review method in the operating guide (an independent reviewer at plan, at a repeated error, and at done) |
| 8 | LiquidGlass, `https://liquidglass.onemorethink.dev` (open source, React and WebGL2, version 3.2): 4 screenshots from the owner (8 Dec 2026); then all 21 components viewed in light and dark, at rest and pressed | 21 glass controls, each with one physical behaviour (lens, swell, droplet, stretch, pour, unfold, rise, lean-in, wave) and its own "use it for / not for" rules. One renderer for all the glass, which stops when nothing moves; a plain look without WebGL2 or with reduced motion, never a blank box | The behaviour and the restraint of every Galaxy Glass control (§2A, D-193). Ideas only: no code, shader or asset is copied |
| 9 | A short video the owner shared (3 screenshots, 8 Dec 2026) | The same kind of controls: a switch knob that lands with a small spring overshoot, a tab indicator that stretches like liquid as it slides, a slider thumb that grows into a glass lens while held, "Continue →" that becomes "Done ✓" | §2A |
| V1 | The owner's video (8.2 s, sha256 `7e846ba8571c`) | A glass UI kit panel on a pastel lilac and mint background builds itself group by group: buttons, a search field, an icon row, a checkbox, a select, chips, tabs, a toast and an upgrade card | §12 (class and club pages, search, onboarding) |
| V2 | The owner's video (60.0 s, sha256 `a0a032e92bf3`) | A dark launch film for a desktop account switcher: word-by-word headlines, a step track with a running timer, a six-digit code that expires, a logo reveal, numbered chapters, windows that tile, a chip that travels along a dashed arc | §12 (sign-in, live, profile, dashboards, onboarding and launch film) |
| V3 | The owner's video (7.0 s, sha256 `081b94113487`) | Four phone screens in bright one-colour themes: a coffee order that frosts into "Order placed", an e-bike dashboard with counting numbers, a reward chest that bursts open, a heart-rate screen with a live number and line | §12 (feed, live, class and club pages, paywall) |
| V4 | The owner's video (45.4 s, sha256 `3805b1bea304`) | A promo for an open-source glass control kit: a slide-to-confirm lens, toasts and a notification pile, a toolbar whose icons say their names, then a switch, slider, checkbox, select, dropdown menu, search and action button | §12 (most places) |
| V5 | The owner's video (17.5 s, sha256 `4342daa8c860`) | A light grey gallery of 14 "liquid optics" controls: toggle, lens scrubber, curved button, pinch clear bar, lens tabs, waveform lens, loupe, dial, magnetic merge, tilt stepper, blob loader, droplet rating, fluid menu button, rail confirm | §12 (feed, player, class pages, paywall, creator tools) |
| V6 | The owner's video (28.1 s, sha256 `bac42ea1c39f`) | A phone assistant app, mostly white with one dusk scene: spaces as planets, a 3D stack of saves, a ring calendar, a subscription orb, a payment sentence, a hidden code, a day strip, a checklist with confetti, photo clusters | §12 (most places) |
| V7 | The owner's video (6.0 s, sha256 `9d04fe5c88fc`) | Six glass controls on white and light grey: switch, tabs, volume slider, "Continue → Done", "Get Started", search with a clear button | §12 (feed, player, class pages, profile, search) |
| V8 | The owner's video (6.0 s, sha256 `afdedce79920`) | Six controls, three light and three dark: a six-box passcode, a password strength meter, a fingerprint ring, filter chips, a cylinder date picker, a stepper with a rolling number | §12 (sign-in, paywall, search, creator tools, dashboards) |
| V9 | The owner's video (12.1 s, sha256 `60265f0f140e`) | 36 white-on-black icon micro-interactions in a 6 × 6 grid (like, follow, send, copy, bookmark, download, lock, notify, page dots, loader glyphs) | §12 (most places) |
| V10 | The owner's video (32.0 s, sha256 `867549b4f87c`) | A dark wall of about 50 particle-dot loaders, each named by a verb (Uploading, Translating, Thinking, Syncing, Planning, Loading …), white dots with a few orange ones; the camera zooms in and out | §12 (creator tools, onboarding) |
| V11 | The owner's video (20.0 s, sha256 `8afcbadad76c`) | Reference 2 in motion: the 36 interactions on black, the columns drifting, and a travelling light that lights the rims of the tiles it passes | §12 (onboarding); the 36 stay in §5 |

Rows 8 and 9 keep no image files: the screenshots show other people's posts and photos. Rows V1 to V11 are the owner's videos of 12 Dec 2026; no video is stored in the repository, because the repository is public and the videos show other products' names and designs. The length and the first 12 characters of each video's sha256 identify it.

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
All 10 are rendered on the same 5 screens (Home, Sign-in, Class page, Drama player, Club page), in dark (the only theme, D-218), English and Hindi. Each is scored on:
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

**One theme: dark (D-218, the owner, 12 Dec 2026).** There is no light theme and no theme setting. The pale bands (Sunrise, Cloud Line) are used only as accents and glass tints on the dark galaxy, never as a page background.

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
| 3 | Pull Cord | not used: Tribe has one dark theme and no theme toggle (D-218) |
| 4 | Theme Switch | not used: Tribe has one dark theme (D-218) |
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
  - en and hi screenshots in dark (the only theme, D-218), across the full, lite and static tiers;
  - the screen's rows in §12.

## 12. The owner's 11 videos (12 Dec 2026): every element and where it lives
> **Owner's words (12 Dec 2026), verbatim:** "Add these rules to.gods plan UI stage.I am giving you some videos study them ask your UI agent to study them and incorporate every elemnt at the right place.  .these videos in a beautiful way.  Our app is to be dark background . you make the guide, if you have made a guide," and, with three more videos (byte for byte V3, V6 and V4): "Add these too after studying." (God's Plan Annex A12)

**Dark only (D-218):** the owner chose a dark background on 12 Dec 2026. Tribe has one theme: the galaxy at the back, the content brightest, glass in front. Every light look in the videos is taken here in its dark form or listed as not taken.

**How to read the tables:**
- The videos are V1 to V11 of §1. A time like "V7 0:01" is minutes and seconds into that video.
- The columns "What the video shows" and "Motion" are what was seen in frames taken from the videos [looked at]. The frames were taken at 1 to 8 a second, so a time is good to about one frame (125 ms at 8 a second, 1 s at 1 a second).
- The columns "Tribe place", "Made dark" and "Budget phone and fallback" are Tribe's design choices, made from this bible.
- "Already in §…" means the element is already in this bible; the row then says only what is new.
- The tiers are Full, Lite and Static (§8). "Reduced motion" is the phone's setting. "A live layer" is one of the 2 live blur layers a screen may have (§2A, §9). Every motion in Tribe stays a spring under 300 ms (§2) unless the row says otherwise; a film's slower pace is never copied into the app.
- Error colour: §4 has no colour for an error (an expired code, a delete). Rows that need one say "the error colour (pending)"; P006 §2G sets it (D-218): it must differ from `accent.warm` (Like, live) and pass the contrast check on `space.deep`.

**How to use §12:** each P006 direction (§3) shows, on its 5 screens, the rows of those screens below. Every screen's design gate (§11) opens this section, takes the rows of its place, and checks each one: the element is there, it is dark as the row says, it moves as the row says, and it keeps its budget and fallback. A row is not a feature: it changes how a screen looks and moves, never what the screen does.

### Sign-in (P007, P009; `docs/design/sign-in.md`, OA-07)

| Video and time | What the video shows | Tribe place | Made dark | Motion [looked at] | Budget phone and fallback |
|---|---|---|---|---|---|
| V8 0:00-0:03; V2 0:11-0:14; V6 0:14-0:16 | Six boxes for a code with a small gap after the third. The box being typed glows and shows a caret; a line under says "Entering code 4 / 6". When all six are in, a light runs across the digits and a "✓ Verified" chip appears (V8). A countdown under the boxes turns red at the end; when the time is out every box outline turns red, "Expired." shows, and a white pill "Send a new code" appears (V2). A thin bar drains with the time left (V6) | The SMS code step: six boxes, gap after three, "Entering code 4 / 6"; the 60 s wait before "Resend code" is the draining bar; when the code is refused as too old, the boxes take the error colour and the screen shows sign-in.md's own words. The 6-digit PIN step uses the same boxes with dots, never digits | Boxes `glass.tint` with a `glass.border` rim on the galaxy; the active box rim `accent.primary` with a soft glow (glow is allowed for focus, §10); digits `text.star`; the line and the bar `text.muted`; the error colour (pending) | Each digit lands in one frame; the light crosses the six digits in about 250-500 ms and the chip follows about 250 ms later (V8, 4 a second); the red comes in one frame (V2) | Tint and rim only, no blur: the same on every tier. Reduced motion: no light run, the chip just appears |
| V8 0:00-0:02 (top right, dark) | A dark field with a lock; each character adds a dot and the newest dot glows; four bars fill and turn from grey to bright blue as the password gets stronger; a chip says WEAK, FAIR, GOOD, STRONG | The PIN step, only if sign-in.md adds a rule against easy PINs (it has none today); until then this row is not used | Field `space.deep` with `glass.border`; bars `glass.tint` when empty, `accent.primary` when full; chip text `text.star` | One dot per key; a bar fills in about 2 frames (about 330 ms, 6 a second) | Plain bars, no blur. Reduced motion: bars change without filling |
| V2 0:05-0:14 | A step track: six dots with names; the line fills from one dot to the next as each step ends; the current name is brighter; a small spaced capital line ("STEP 03") sits over the big heading; a timer counts up in the corner | The sign-up steps: number, code, 18+, PIN. Already in §5 (35 Step Track); new: the line fills between dots and the current name is brighter | Line and dots `text.muted`, the done part and current name `text.star`; the small line in Hindi is plain Devanagari, not spaced | One fill took about 1 s in the film (2 a second); in Tribe a spring under 300 ms | Lines and dots, no glass. Reduced motion: the line jumps |

### Feed and Home (P014, P027, P036, P071)

| Video and time | What the video shows | Tribe place | Made dark | Motion [looked at] | Budget phone and fallback |
|---|---|---|---|---|---|
| V7 0:01; V5 0:00-0:05 (Lens Segment); V1 0:04-0:07 | Tabs whose selected pill is a clear lens; going to another tab, the pill stretches across both and then lands on the new one (V7). V5's three tabs read "Recommended, Featured, Latest" in Chinese | The feed's top tabs and the profile tabs. Already in §2A (Lens); new: the stretch half-way | Track `glass.tint` over the galaxy; selected label `text.star`, others `text.muted` | About 250 ms from leaving to landing, stretched in the middle frame; no second swing (V7, 8 a second) | The lens counts as a live layer only while it moves (§2A). Lite and Static: a tinted pill slides. Reduced motion: the pill moves without stretching |
| V9 0:00-0:12 (Like, Copy, Refresh); V1 0:03 (icon row) | A heart fills and its count rolls from 128 to 129 (the old number slides out, the new one in); "Copy" becomes "✓ Copied"; a refresh arrow turns once; in V1 a row of round icon buttons where the active one has a ring | The actions on a reel or post: like with its count, "Copy link → ✓ Copied" in the share sheet; pull to refresh on Home. Already in §5 (34 Like) and §2A (Swell); new: the count rolls instead of fading | Heart `accent.warm` when liked; icons are white outlines (`text.star`) with a soft shadow straight on the video, never glass over a playing video (§9) | The count roll takes 1 to 2 frames (125-250 ms); Copy → Copied about 250 ms (8 a second) | No blur; one roll at a time. Reduced motion: the number changes in place |
| V6 0:05-0:08; V3 0:00-0:01 | A card lifts out of a group and grows into a tall card and then the page (V6); a coloured tile grows into a full screen (V3) | A cover in the feed or a rail grows into its class, series or club page; Back shrinks it home (P027, P032, P063, P070) | The cover keeps its art and stays brightest; the page fills in around it on the galaxy; no glass on the moving cover | About 1 s in V6 (2 to 3 a second); in Tribe a spring under 300 ms | One image moving: cheap. The page's glass header fades in after the move, so no blur runs during it. Reduced motion: crossfade |

### Player (P017, P035, P044, P062)

| Video and time | What the video shows | Tribe place | Made dark | Motion [looked at] | Budget phone and fallback |
|---|---|---|---|---|---|
| V5 0:00-0:05 (Lens Scrubber, Waveform Lens); V7 0:00-0:03 (volume); V4 0:35 (Brightness) | While held, a slider thumb becomes a clear lens that magnifies the ticks or sound bars under it; V5's sound wave shows "00:13 / 00:42" | The scrubber and volume of every player (B09, E07). Already in §2A (Lens) and §5 (31, 33); new: in a class replay the scrubber shows the sound wave, so the start of a speaker is easy to find (D17) | Wave `text.muted`, played part `accent.primary`; the lens rim `glass.border` | The thumb swells to a lens within about 1 frame (125 ms) of the press and shrinks about 250 ms after release (V7, 8 a second) | No live blur over a playing video on the budget tier: there the lens is a plain bigger thumb with a rim. Reduced motion: no swell |
| V5 0:03-0:09 (Tilt Stepper) | A "− 1.5× +" pill that leans toward the side pressed and steps the speed (1.5×, 2.0×) | Playback speed in the player's settings sheet (B09, E07) | Pill `glass.tint` and rim inside the sheet; value `text.star` | One step per press; the lean was too quick to time (2 a second) | Inside a sheet, never over the video. Reduced motion: no lean |
| V9 0:00-0:12 (Mute) | A speaker whose sound waves leave and a small × takes their place, and back | Sound on and off on reels, which start without sound (B05) | White outline (`text.star`) with a soft shadow on the video | About 2 frames (250 ms, 8 a second) | Icon only. Reduced motion: swap |

### Live (P040, P041, P043, P067, P073, P097)

| Video and time | What the video shows | Tribe place | Made dark | Motion [looked at] | Budget phone and fallback |
|---|---|---|---|---|---|
| V3 0:00-0:03 (heart rate) | A big live number that climbs from 4 to about 60 and then moves a few units up and down, with a line graph drawing left to right behind it | The creator's own view of a live class or members' live: "watching now" with a thin line of the last minutes (D11, F06) | Number `text.star`, line `accent.primary`, on a glass card over the galaxy, never over the video (§9) | Climbs in about 1 s, then changes every frame or two (6 a second) | One small line, updated once a second. Reduced motion: no counting, the number changes in place |
| V2 0:44-0:45 | Four windows slide from a pile into a 2 × 2 grid | The small live classroom: when a fourth person joins, the tiles rearrange into a 2 × 2 grid (D10); with §6 Layout Swap (D13) | Video tiles are content; the gaps `space.void`; names on small glass chips | Within one to two frames (under 1 s, 2 a second); in Tribe under 300 ms | Moves the video tiles, never blurs them. Reduced motion: tiles jump |
| V9 0:00-0:12 (Notify) | A bell that swings and gains a small dot | "Remind me" on a coming live class or benefits drop (D08, F07) | Outline bell `text.star`; the dot `accent.warm` | One swing per loop (8 a second) | Icon only; one swing (a second is a bounce, §2A). Reduced motion: the dot appears |
| V3 0:05-0:07 (e-bike); V2 0:05-0:14 (timer) | Big numbers that tick: a speed counting up (4, 20, 24), a distance counting down (200 m to 191 m), a timer counting up and turning red | The waiting room's "Starts in 4:59" before a live class or office hour (D08, D22), with §5 (25 Breath Orb) | Digits `text.star`, same-width figures, on a scrim over the galaxy; the last minute in `accent.warm` (the class is about to start: a human moment, not an error) | Digits change in place, one per tick (6 a second) | Text only. Reduced motion: the same |

### Class and club pages (P032, P033, P034, P038, P039, P045, P068, P070, P073, P098)

| Video and time | What the video shows | Tribe place | Made dark | Motion [looked at] | Budget phone and fallback |
|---|---|---|---|---|---|
| V6 0:00-0:02 | Tall coloured cards, one per "space", become a row of small glossy planets at the top; the chosen planet is bigger. Under it: the space's name, a bar in five parts "2 of 5 done", a "Next · 11:00" card with a round play button, and today's items with ticks | The creator page's Orbit (§5 29): once you scroll, the planets of classes, series and club sit in a row and switch between them. The class page: a 5-part bar "2 of 5 lessons done" and a "Next lesson" card with a round play button (A06, D02, D04, D21) | Planets are glass spheres tinted with each product's accent over the galaxy; done parts `accent.primary`, the rest `glass.tint`; the Next card is frost (§2A Card) | The cards curl into a ring and shrink into planets in about 1.3 s (3 a second); in Tribe the planets slide into the row under 300 ms | The 3D curl is not taken (see "Not taken"). Each planet is one pre-drawn image. Static: no shine. Reduced motion: the row appears |
| V7 0:01-0:02; V4 0:40-0:41; V9 0:00-0:12 (Send, Submit, Follow); V6 0:23-0:25 | A button that changes in steps: an arrow circle melts into the pill, the label blurs out and "Done" blurs in, a tick draws (V7); "Deploying" with a spinner inside the pill, then "Deployed ✓" (V4); "+ Follow → ✓ Following" and "Continue → spinner → ✓ Done" (V9); "Signing up" with a spinner, then "✓ Signed up" (V6) | Join → Joining → Joined ✓ on a club or class (F03, D07); the same pill for Publish → Published ✓ (B13) and Send → Sent ✓ (inbox). Already in §2A (Droplet) and §5 (32 Morph); new: the middle state, a spinner inside the same pill while the server answers | Pill `accent.primary`, label `text.star` | V7: the melt about 250 ms, the label change about 375 ms, the tick about 250 ms, about 900 ms in all (8 a second). In Tribe each step is under 300 ms, and the spinner shows only while waiting | One pill, no blur; on Lite and Static the label change is a plain fade. Reduced motion: labels swap |
| V1 0:05-0:07 | An upgrade card: a coloured card with soft glass bubbles in one corner, a title, a white "Upgrade Plan →" pill and a price | The club's tier card on the club and creator pages (F01, F03) | Card from `space.nebula` to `space.strato` with two or three glass planets (Orbit); the price and tier facts on a solid strip (§9: no glass on a money fact) | The card rises and sharpens from a blur in about 0.7 s (3 a second); in Tribe under 300 ms | Planets pre-drawn; no live blur. Reduced motion: the card is just there |
| V3 0:01-0:05 | A frozen chest glows, light rays burst out, it opens, and a reward card rises out with a "Claim" button | Opening a club benefits drop (F07), after §5 25 Breath Orb's wait | Rays in Sunrise colours (`accent.warm`) on the galaxy; the reward card is frost; Tribe draws no chest (see "Not taken") | Glow and rays about 1.5 s, the card rises in about 1 s (6 a second); in Tribe the rays are a celebration like the §2A wave (P006 sets its length) and the card rises under 300 ms | Rays are one pre-drawn image that turns and fades: Full only. Lite: a glow. Static and reduced motion: the card appears |
| V4 0:37 (Select) | A select field whose list grows out of it; one choice is grey with its reason, "Pickup (closed today)" | Choosing a batch for a class: a full batch stays in the list, grey, with "Full · join the waitlist" (D05, D06). Already in §2A (Grow out and back); new: a choice you cannot take stays visible with its reason | The list is glass; the grey choice and its reason `text.muted` (contrast-checked) | Too quick to time at 1 frame a second | One open list per screen (§2A). Reduced motion: the list appears |
| V5 0:03-0:09 (Droplet Rating) | Five stars with a clear glass droplet over the chosen one; "2.0 / 5.0" under | Rating a class (D24), with §5 (2 Star Rating); new: the droplet follows the thumb across the stars | Chosen stars `accent.warm`, others `text.muted` outlines; the droplet is a lens | The droplet sits on the chosen star; its move was too quick to time (2 a second) | A lens: a live layer while held. Lite and Static: a tinted circle. Reduced motion: stars fill in place |
| V6 0:24-0:25 | Confetti bursts out of a button that has just become "✓ Signed up" | Finishing a course (D21), the one celebration §6 already allows | Confetti in Sunrise and Cloud Line colours on the galaxy | The burst lasts about 1 s (3 a second) | At most 40 small pieces: Full only. Lite and Static: the §2A wave only. Reduced motion: no confetti |

### Paywall and checkout (P021, P022, P060, P061, P069, P072)

| Video and time | What the video shows | Tribe place | Made dark | Motion [looked at] | Budget phone and fallback |
|---|---|---|---|---|---|
| V4 0:00-0:06; V5 0:06-0:10 (Target Rail Confirm) | Slide to confirm: on press the white knob turns clear; as it slides it becomes a lens that magnifies and bends the label, with a thin rainbow edge; at the end a white circle with a spinner (V4). A green lens slid along a ruled rail to "✓ Unlocked" (V5, in Chinese) | Slide to pay or unlock (C04, C06, E05). Already in §2A (Lens; the amount stays on the solid card above); new: the knob turns clear on press, the rail has ticks, and a spinner waits at the end until the server confirms, then the §2A wave | Track `glass.tint`, ticks `text.muted`, knob rim `glass.border`; the rainbow edge is the §2A 1 dp fringe | The knob turns from white to clear in about 2 frames (about 330 ms, 6 a second); the slide follows the finger | A live layer while held. Lite and Static: a tinted knob with a rim, no fringe. Reduced motion: no bend. TalkBack: a plain "Pay ₹…" button |
| V6 0:10-0:12 | A sentence, "Pay Verizon $84.20 from Visa 6411.", with the card's name underlined; tapping it grows a small list out of the word (three ways to pay, a tick on the chosen); under it "Not now" and a black "Pay $84.20" | The checkout summary as one sentence: what, how much, and from which way to pay; tap the way to pay to change it; the main pill says the amount (C04) | The summary card is solid (92 % or more, §9) in `space.deep`; amount `text.star`; the way to pay underlined in `accent.primary`; the Pay pill `accent.primary`; "Not now" a glass pill | The list grows out of the word in under 0.5 s (2 a second); in Tribe under 300 ms | The summary is solid, so no blur; the open list is a live layer. Reduced motion: the list appears |
| V8 0:00-0:06 (fingerprint, dark) | A fingerprint in a ring of ticks; an arc sweeps round with a bright dot at its head; "SCANNING BIOMETRICS · 52 %"; at 100 % a tick and "IDENTITY VERIFIED" | Around the phone's own fingerprint check before a payment or payout (C04, C09), with §5 (21) | Ring and arc `accent.primary` on `space.void`; the small line `text.muted` | 0 to 100 % in about 1.25 s, the tick about 0.5 s later (4 a second) | Android draws the real check (BiometricPrompt); this ring only shows Tribe's wait and result. Reduced motion: no sweep |
| V3 0:00-0:01; V9 0:00-0:12 (Lock) | The order screen frosts over and "Order placed" comes up with the item in a frosted pane (V3); a padlock opens (V9) | The moment after paying: the page frosts, "You're in" comes up with the cover, and the lock on the cover opens; then the §2A wave (C04, C06) | The frost dims toward `space.deep`; the cover stays brightest; the lock `text.star` | The frost about 0.5 s (V3, 6 a second); the lock opens in about 250 ms (V9, 8 a second) | A full-screen live blur is forbidden (§10): the frost is one picture of the page, blurred once, so it costs no live layer. Reduced motion: crossfade |
| V6 0:07-0:10 | "£94.97 subscriptions this month"; a glass orb holds one service's logo with a red arc round it and the price at the arc's end; "Free until Friday, then £15 a month" | A club membership's renewal: an orb with the creator's face, an arc for the days left, and "Renews on …, ₹…" under it (C07) | Orb: a glass sphere over the galaxy; arc `accent.primary`, `accent.warm` in the last 3 days; the price on a solid chip (§9) | The orb grows out of a cluster in about 1 s (2 a second); in Tribe under 300 ms | One pre-drawn orb, no live blur. Reduced motion: no growth |

### Profile, Library and settings (P010, P011, P030, P036, P088, P090)

| Video and time | What the video shows | Tribe place | Made dark | Motion [looked at] | Budget phone and fallback |
|---|---|---|---|---|---|
| V2 0:01-0:04 | A row of account chips that arrive one by one; one chip glows softly and the others dim; under it "1 OF 4 SIGNED IN" | Switching between your own profile and creator mode (A05) | Chips are glass pills; the chosen one has a soft `glass.highlight` glow (allowed for selected, §10); the others `text.muted` | Chips about 250 ms apart; the glow comes in over about 500 ms (4 a second); in Tribe under 300 ms | No blur. Reduced motion: the chosen chip just changes |
| V6 0:25-0:28 | "Lisbon · 9 things. Tap one to read it, pull one out to forget it." Nine round photos packed in a soft flower-shaped glass shape; before it, small clusters, one per group | A Library collection: up to 9 round covers in one glass shape; tap one to open it; pull one out to take it out, with an Undo toast (A09) | The shape is frost over the galaxy (§2A Card); covers brightest; the name `text.star` | The clusters zoom into one shape in about 0.7 s (3 a second); in Tribe under 300 ms | Nine images and one shape; a tint is enough, no live blur. Reduced motion: no zoom |
| V9 0:00-0:12 (Bookmark, Add to Cart); V2 0:46-0:48; V6 0:02 | A bookmark fills; a dot drops into a bag and a badge appears (V9); a chip travels along a dashed arc from one window to another while a line counts "2 of 5 sessions here" (V2); "Your world · 12,480 saves" over round pictures (V6) | Save: the bookmark fills, a small copy of the cover flies along an arc to the Library tab, which shows the §5 19 badge; the Library heading counts the saves (A09) | Filled bookmark `accent.primary`; the flying cover is content; the badge `accent.warm` | The bookmark fills in about 250 ms (8 a second); the arc trip about 1 s in V2 (2 a second); in Tribe under 300 ms | One small image moving. Reduced motion: no flight, only the badge |
| V9 0:00-0:12 (Download) | An arrow drops into a tray, a ring runs round, a tick takes its place | Download for offline use and teaching resources (A12, D18) | Outline `text.star`; ring `accent.primary` | The drop about 250 ms (8 a second); the ring follows the real progress | Icon only. Reduced motion: ring without the drop |
| V7 0:01-0:02; V5 0:01-0:02 (Optics Toggle); V4 0:34 | A switch whose knob swells into a clear bubble while it moves (the green track shows through it) and then settles | Every switch in settings: quiet hours, privacy, data saver (A10, G10, A12). Already in §2A (Lens); new: the knob swells while moving | Track `glass.tint` off and `accent.primary` on; knob rim `glass.border` | Travel about 250 ms; the knob stays big about 375 ms more, then settles (V7, 8 a second); in Tribe it lands with at most one 4 % overshoot (§2A) | A live layer only while moving. Lite and Static: a plain knob. Reduced motion: no swell |

### Search (P087)

| Video and time | What the video shows | Tribe place | Made dark | Motion [looked at] | Budget phone and fallback |
|---|---|---|---|---|---|
| V9 0:00-0:12 (Search); V7 0:01-0:02; V5 0:00-0:05 (Pinch Clear Bar) | A search icon that stretches into a field; once there is text, the × pinches off the field as its own small drop; clearing pulls it back in | The search field (A08). Already in §2A (Droplet); new: the icon stretches into the field | Field `glass.tint` on the galaxy; text `text.star` | The × separates in 1 to 2 frames (125-250 ms) after the first letters (V7, 8 a second) | A shape, not a blur. Reduced motion: the × appears |
| V4 0:39 | A command search: the best match finishes the typed word in grey, and the result row shows its kind ("Actions") at the right | The top match finishes the typed word in grey; each result says its kind at the right: Creator, Class, Series or Club (A08) | Typed text `text.star`, the grey ending and the kind `text.muted`; the kind in Hindi on a Hindi phone | Appears with the typing; not timed (1 a second) | Text only |
| V8 0:00-0:06 (chips); V1 0:03-0:05 | Chips in a field, each with ×; suggestions under it with +; tapping one flies it into the field; "5 SELECTED" | Search filters (A08); the topics a learner picks in onboarding; a class's tags when it is published (D03) | Chips are glass pills; chosen ones with an `accent.primary` rim; the count `text.muted` | A chip flies in within 1 to 2 frames (250-500 ms, 4 a second); in Tribe under 300 ms | Shapes only. Reduced motion: chips appear |

### Inbox and notifications (P036, P042, P074)

| Video and time | What the video shows | Tribe place | Made dark | Motion [looked at] | Budget phone and fallback |
|---|---|---|---|---|---|
| V4 0:11-0:24 | Tapping "Notify" brings a toast up from the bottom: a title, a line and one action ("Undo" or "Open"); a new toast takes the old one's place; "Show less" and "Clear" open the pile into a list, each card with its action | Toasts and the notification list (A10). Already in §2A (Lean-in) and §6 (Toast Stack); new: at most one action per toast, and the pile that opens into a list | Toast is glass over the galaxy; its action a small glass pill; title `text.star`, line `text.muted` | A toast lands within one frame (under 0.7 s, 1.5 a second); the page behind bends for about one frame | A toast is a live layer while it shows. Lite: tint, rim and shadow. Reduced motion: no lean-in |
| V4 0:25-0:29 | A toolbar of round icon buttons (back, archive, report, snooze, more); the one you touch grows from an icon into icon and name ("Snooze") while the last one shrinks back | A notification's actions (Archive, Report, Snooze) and a message thread's header (A10, F02) | Glass pills; the name `text.star`; Hindi names are longer, so the pill grows to fit and never clips | Too quick to time at 1 frame a second; in Tribe under 300 ms | Shape change, no blur. Reduced motion: the name appears. TalkBack reads the name anyway |
| V6 0:12-0:14 | "Put away what can wait": cards tagged Friends, Family, Work, Health; a swipe drops one into a "Tomorrow" drawer at the bottom; the background is a dusk sky, dark blue over orange | Notifications: swipe one down into "Later"; it comes back when quiet hours end (A10), with §5 (20 Swipe Actions) | The dusk is the galaxy with a Sunrise horizon (the Dune Aurora direction, §3); cards are frost; the drawer is solid glass | A card falls into the drawer in about 0.5-1 s, tilting a little (2 a second); in Tribe under 300 ms | At most 2 cards frosted live, the rest tinted. Reduced motion: the card fades into the drawer |
| V6 0:10-0:28 (bottom bar); V9 0:00-0:12 (Send) | A composer pill: + at the left, the text field, a microphone at the right; "Send ↗" that turns into "Sent ✓" | The composer in club channels, class questions and comments (F02, D12, F08) | Composer glass over the content; the send arrow `accent.primary` | Send → Sent in about 250-375 ms (8 a second) | The composer is a live layer (content moves under it). Lite: tint. Reduced motion: swap |
| V4 0:38; V9 0:00-0:12 (Pin) | A dark menu: Rename, Duplicate, Share, then a line and Delete in red; a pin that drops in | The ⋯ menu of a message or post, with Pin for the creator (F08), and a draft's menu (B01). Already in §2A (Grow out and back); new: the risky choice last, after a line | Menu glass; choices `text.star`; Delete in the error colour (pending) | Not timed (1 a second) | One open list per screen (§2A) |

### Creator tools (P011, P012, P013, P015, P016, P020, P026, P031, P035, P038, P047, P051)

| Video and time | What the video shows | Tribe place | Made dark | Motion [looked at] | Budget phone and fallback |
|---|---|---|---|---|---|
| V5 0:06-0:10 (Fab Fluid Menu); V9 0:00-0:12 (Add) | A round + button that grows into a small menu of four choices; a + that turns into × | The create button: + grows into the creation menu (reel, photos, class, live) and turns into × to close (B01). Already in §2A (Grow out and back) and §5 (32 Morph); new: + turning into × | Button `accent.primary`; menu glass; choices `text.star` | The menu opens within one frame (under 0.5 s, 2 a second); + → × about 250 ms (8 a second) | One open list (§2A). Reduced motion: the menu appears |
| V10 0:00-0:32; V9 0:00-0:12 (Orbit Pair, Dot Ring, Constellation, Dot Grid) | About 50 small animations made of white dots with a few orange ones, each with a verb under it: Uploading (dots rise from a ring), Translating, Thinking (a ball of dots), Syncing, Planning (a spiral like a galaxy), Loading (a ring of dots), Searching (a magnifier of dots), Publishing | Work that takes time: uploading (B04), checking the video (B07), packaging (B08), captions (B10), publishing (B13), searching (A08); each process has its own shape and its verb in English and Hindi. Already in §5 (6 Arc Breath, 7 Breath Rings, 13 Upload, 15 Radar); new: drawn as star dots, and "Planning"'s spiral becomes Tribe's own wait sign | Dots `text.star` with a few `accent.warm`, on `space.deep`; the verb `text.muted` | Each loops smoothly in about 1-2 s (8 a second) | One per screen, under 200 dots. Lite: half the dots. Static and reduced motion: one still frame of the shape and the progress number. Never for page loading: that stays §5 (27 Skeleton) |
| V6 0:16-0:18 | A week strip with dots; a purple glass block "8 am to 11 am" with a handle at the bottom, dragged to block the morning; meetings slide down, each marked "was 9:00"; a sentence "3 meetings move to the afternoon, and 4 people get told"; a black pill "Hold to keep mornings" | The creator's timetable: drag a glass block to move or block class times; moved sessions say "was 9:00"; a sentence says how many learners are told; "Hold to move" confirms. The same for cancelling a class (D05, D23) | Block glass over the galaxy with an `accent.primary` rim; the sentence's numbers `text.star`, the rest `text.muted` | The block grows and the sessions slide in about 1 s (2 a second); in Tribe under 300 ms | The block is a live layer while dragged. Lite: tint. Reduced motion: no slide. Hold to confirm is for changes that tell other people; delete keeps the §2A dialog |
| V6 0:18-0:21 | "Pay on": a strip of five days (Today 8 to Fri 12), the due day filled with a dot under it; after "Schedule" the sentence rewrites itself with a tick | Post later (B13) and choosing a reminder day (D08): a strip of the next days; the summary sentence rewrites with the choice. Already in §2A (Wheel); new: within a week, a strip instead of the wheel | Chosen day filled `accent.primary`, digits `text.star`; other days `text.muted` | The sentence rewrites word by word in about 0.7 s (3 a second); in Tribe under 300 ms | Text and shapes. Reduced motion: the new sentence appears |
| V6 0:23-0:25 | "Here's what I checked, and what I'll do": rows tick one by one; the current row has a spinner, then a green tick | Turning on creator mode and permission to earn: the checks tick as they run (A05, C01), with §6 Checklist | Ticks `accent.primary`; done rows `text.star`, waiting rows `text.muted` | Rows tick about 0.3-0.7 s apart (3 a second), as the checks finish | Text and icons. Reduced motion: ticks appear |
| V5 0:00-0:05 (Optical Loupe) | A round glass loupe slides along a ruler and magnifies the ticks under it | Setting a price in steps: a loupe over the §5 36 Notch Slider shows the price under the thumb (C02, D03, F01) | Ticks `text.muted`; the price `text.star` on a solid chip above (§9) | Follows the thumb (2 a second) | A live layer while held. Lite and Static: a tinted circle with the value |
| V6 0:14-0:16 | A code shown blurred until you tap it ("It stays hidden until you tap it"), with "Fill it in" under | The creator's payout account: the number stays hidden until held, then shows for a short time (C09) | The number sits on a solid card (§9), hidden by a mask, not by glass; `text.star` when shown | The blur clears in one frame (1 a second) | A mask, not a live blur: no cost |
| V8 0:00-0:06 (stepper, dark) | Round − and + buttons with the number in a box between them; the number rolls up or down; small ticks under it with a marker | Seats in a batch (D05, D06), with §5 (26 Quantity); new: the number rolls | Buttons glass; number `text.star`; ticks `text.muted` | One roll in about 250 ms (4 a second) | Text only. Reduced motion: the number changes in place |

### Dashboards (P024, P050, P065, P075, P093; the staff phases)

| Video and time | What the video shows | Tribe place | Made dark | Motion [looked at] | Budget phone and fallback |
|---|---|---|---|---|---|
| V6 0:16-0:23 | Big sentences in two tones: the facts dark, the rest grey ("3 meetings move to the afternoon, and 4 people get told"; "Today's work · Thursday has a clash"); a small "2 of 3" with chips | The creator's home: a short daily summary in two tones, one card per item, "2 of 3" (B15) | Facts `text.star`, the rest `text.muted` (contrast-checked on the worst galaxy region); cards frost | Cards slide in about 0.3-0.7 s (3 a second); in Tribe under 300 ms | Text; at most 2 frosted cards live. Reduced motion: no slide |
| V4 0:30-0:31; V3 0:00-0:03 | A big number that counts up ("654 → 700+"); a live number climbing | Earnings, members and completion in creator insight (C08, E11, F10). Already in §6 (Count Up); new: it counts once, on the first view of the day, then stays | Number `text.star`; the "+" `accent.primary` | About 1 s (1 a second) | Text only. Reduced motion: the final number |
| V2 0:00-0:14; V8 0:00-0:06 | Small spaced capital lines over headings and fields ("1 OF 4 SIGNED IN", "STEP 03", "TIME SPENT", "PASSCODE VERIFICATION · 6-DIGIT OTP") | Small lines over headings in creator insight and the staff console (§7 already has them), and the step count in sign-up | `text.muted`; in Hindi plain Devanagari of the same size, never spaced (spacing breaks the line along the top of Devanagari letters) | None | Text only |

### Onboarding and launch film (P036 for the first run; the launch film has no phase in CROSSWALK)

| Video and time | What the video shows | Tribe place | Made dark | Motion [looked at] | Budget phone and fallback |
|---|---|---|---|---|---|
| V2 0:00-0:04; V4 0:08-0:11 | Headlines that arrive word by word, each word going from blurred and faint to sharp; the old line blurs out as the new one comes | Onboarding headlines, the first-run tour, the launch film, series hooks (E06, E09). Already in §5 (14 Text Reveal); new: whole words only, never letters (single letters would break Devanagari's joined letters) | `text.star` on a scrim over the galaxy | Each word about 250 ms, a line about 500 ms, the old line leaves in about 250 ms (4 a second) | The per-word blur on Full only; Lite and Static: a fade. Reduced motion: the whole line at once |
| V2 0:27-0:29, 0:40-0:41, 0:47; V2 0:29-0:48 (captions) | Numbered chapters: "01 Add each account once." with a large outline number; a caption in a dark pill at the bottom of each scene | The first-run tour (A07, with §6 Click-through): numbered pages, a caption in a glass pill | Outline number in `glass.border`; words `text.star` | The chapter blurs in over about 0.5 s (2 a second) | Text. Reduced motion: no blur |
| V1 0:01-0:07 | A panel builds itself group by group: header, buttons, search, icons, list, tabs and toast, then the upgrade card; each group fades up from a blur | The first open of Home after sign-up only: the groups arrive in order (A07). Never on a later open | Groups on the galaxy; content brightest | Groups about 0.3-0.7 s apart, about 5 s in all (3 a second); in Tribe the whole build is under 300 ms, about 50 ms between groups | Fades only, no blur. Static and reduced motion: no build |
| V9 0:00-0:12 (Page Dots) | Three page dots; the current one stretches into a short pill and moves | Onboarding pages (§6 Pagination: onboarding only) | Current pill `text.star`, others `text.muted` | About 250 ms (8 a second) | Shapes. Reduced motion: jump |
| V11 0:00-0:20; V10 0:00-0:10 | Columns of tiles drift slowly, one column up, the next down; a soft light travels across and lights the rims of the tiles it passes (V11); a wall of tiles drifts (V10) | The welcome screen before sign-in: columns of real class, series and club covers drift over the galaxy; one star travels and lights the rims of the glass near it | Covers are content; rims `glass.border`, lit by `glass.highlight` near the star | Slow and steady, about one tile a second (6 a second) | Full only. Lite: the columns drift, no light. Static and reduced motion: still covers. On no other screen: the light redraws every rim each frame |
| V2 0:20-0:26, 0:55-1:00; V4 0:07-0:08, 0:41 | A logo comes out of the dark with thin light rays and drifting dust, the name comes in under it, three small chips under that; a title on black with a purple and cyan glow at the edges and faint stars; "Deployed ✓" on a starfield | The launch film's title and end card, and the app's splash: Tribe's own mark comes out of the galaxy with rays and star dust | `space.void` to `space.nebula`; rays `glass.highlight`; dust `text.star` | Rays and dust about 2-3 s (2 a second) | The film is a video file. The splash stays within the P006 cold start budget; Static: a still |
| V2 0:15-0:19 | A big statement, "10 switches × 5 min = 50 min", with the result in red-pink; tilted cards with words fly past with motion blur | The launch film only: one big number statement with the result in `accent.warm` | `text.star` and `accent.warm` on `space.void` | The cards cross the screen in about 1 s (2 a second) | A video file, not in the app |

### Not taken

| What (video and time) | Why not |
|---|---|
| Product names, brand marks and logos: the account switcher's name and icon (V2), the glass kit's name, its maker's logo and the end card's links and slogans (V4), the gallery's name (V5), "UI Moments" (V9), "UI/UX Studio" (V11), the service logos in the subscription bubbles, the shop, bill and card names (V6), the stars counter (V4) | Other products' names and marks: Tribe takes the ideas only (as D-193) |
| The light backgrounds: pastel lilac and mint (V1), white grid paper (V4), the light grey gallery (V5), white screens (V6, V7), the light grey end scenes (V2 0:50-0:53), bright full-screen orange, ice blue and green (V3) | Light-only looks; Tribe is dark only (D-218). Their controls are taken above in dark form |
| One big glass panel that holds glass controls (V1) | Glass on glass: over the glass budget (2 live layers) and against §9 (glass only where something lies behind it to bend) |
| "Get Started" keeps tilting and wobbling for seconds after the press (V7 0:01-0:06) | More than one swing is a bounce (§2A, §10) |
| 3D: cards curling into a ring (V6 0:00-0:02), a spiral of thousands of round saves (V6 0:02-0:05), a ring calendar on a plate (V6 0:05-0:07), a turning bike (V3 0:05-0:07), the chest and folder models (V3, V6), a wire cube (V9) | Many textured 3D objects would cost 60 fps on the budget phone; the models are another product's style; the cube has no Tribe place |
| A sun and moon dark mode button (V9) | Dark only (D-218) |
| The whole background turning red as the film gets tense (V2 0:11-0:15) | The galaxy stays the galaxy; an error colours only its own element |
| A live full-screen frost (V3 0:00-0:01, if done live) | §10 forbids full-screen live blur; taken only as a picture blurred once (paywall rows) |
| Keyboard key caps, desktop windows and a menu bar (V2 0:29-0:48) | Tribe is an Android phone app: no keyboard shortcuts, no windows |
| A menu icon that turns into × (V9) | Tribe's navigation is the bottom tab bar (§5 11) |
| The blob loader of three merging drops (V5, Tri-Body Droplets) | A merging-blob shader on every frame costs the budget phone; star-dot loaders and skeletons cover waiting |
| The dial with a number in the middle (V5, Crystal Crown) | It repeats §5 26 Quantity and 36 Notch Slider; a dial is hard with one thumb and with TalkBack |
| A star that bursts (Favourite) and a thumbs up (V9) | Tribe has one Like and one Save; a third reaction would confuse |
| Floating glossy bubbles of logos (V6 0:07) | Brand marks, and many moving glossy objects at once cost 60 fps |
| A wall of about 50 loaders moving at once, with a zoom (V10 0:00-0:19) | Many animations at once cost 60 fps; Tribe shows one loader per screen |
| "Ask your agent" (V6) | Tribe has no assistant; only the composer's shape is taken (Inbox) |
