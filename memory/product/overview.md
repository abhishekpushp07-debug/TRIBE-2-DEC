# Requirements: Tribe (focused edition: one engine, three products)

> - **Source of truth:** the owner's four TRY books (`sources/books/`).
> - **Rules:** `try/README.md`, the owner's golden rules, verbatim.
> - The legacy requirements are in `overview-legacy-2026-12-07.md` (frozen).

## Core Value
One Android app where Indian student creators earn in three ways on one shared engine. Each sale is a promise the system proves.
1. **Classes:** a recorded course or a live batch. A learner gets exactly what was promised.
2. **Micro-drama:** vertical series in episodes of about 90 seconds. The first episodes are free; the rest open with a season pass or a single unlock.
3. **Fan club:** monthly memberships, paid single videos and members' live.

**Lines that never move:**
- adults 18+ only;
- no adult or explicit content;
- no paid private chat and no DMs;
- no payment outside the app.

**What counts as progress (ED03 p005):**
- a learner finishes a course they paid for;
- a viewer finishes a season;
- a member stays a second month;
- a creator's statement matches their bank transfer.

## Personas & Roles
- **Guest:** opens a shared link and sees only an approved cover and summary (A01).
- **Learner / viewer / member (adult, 18+):** one account, one private Library and receipts.
- **Creator:** one creator page across all three products; creator mode, age and permission to earn are three separate decisions.
- **Studio delegate (teaching assistant or editor):** a scoped, expiring assignment; never sees payouts (V3 S08).
- **Staff reviewer / finance / support:** reads only through an assigned case; every read is audited (G15, G16).
- **Owner (founder):** runs the founder checks on two phones and decides the gates.

## Features
Every ED03 feature (111) is in scope, delivered in the phase shown. The V3 units and steps are folded into the matching phases (`try/ROADMAP-100.md`).

| ID | Feature | Persona | Phase |
|---|---|---|---|
| F-A02 | Sign-up and account recovery: Start and finish a sign-in through the approved issuer with PKCE. | Everyone (guest, learner, viewer, member, creator) | P007 |
| F-G16 | Audit history and accountability: Read a private history of permitted changes to a resource they control. | Everyone, plus staff reviewers | P008 |
| F-A03 | Age and pilot eligibility: Read their own coarse eligibility status and allowed next steps. | Everyone (guest, learner, viewer, member, creator) | P009 |
| F-A04 | Profile identity and handles: Claim and rename one handle with a conditional update. | Everyone (guest, learner, viewer, member, creator) | P010 |
| F-A06 | Public profile and privacy controls: Set an audience for each configurable profile field. | Everyone (guest, learner, viewer, member, creator) | P010 |
| F-A05 | Switching on professional mode: Turn the creator workspace on or off for their own account. | Everyone (guest, learner, viewer, member, creator) | P011 |
| F-B01 | Creation menu and drafts: Create a private draft with a first revision from a shot list or blank. | Creator (teacher, series maker, club creator) | P012 |
| F-B04 | Resumable media uploads: Reserve one upload for a draft and send bytes in resumable chunks. | Creator (teacher, series maker, club creator) | P013 |
| F-B05 | Reels and short videos: Create a short from an authorised source revision with a start, end and crop. | Creator (teacher, series maker, club creator) | P014 |
| F-B07 | Media inspection and quarantine: Read a safe inspection status for their own upload. | Creator (teacher, series maker, club creator) | P015 |
| F-B08 | Video conversion and packaging: See the preparation state of their own video and its checks. | Creator (teacher, series maker, club creator) | P016 |
| F-B09 | Adaptive playback and orientation: Open one playback session for one edition they are allowed to watch. | Creator (teacher, series maker, club creator) | P017 |
| F-G14 | Device and session controls: List their own devices and sessions with coarse labels and a nickname. | Everyone, plus staff reviewers | P018 |
| F-C01 | Permission to earn: Read their own earning decision for a channel: can draft, can sell, next step. | Buyer and creator (money) | P020 |
| F-C02 | Price catalogue and quotes: Request a quote for an offer on their channel. | Buyer and creator (money) | P020 |
| F-C04 | Checkout by channel: Create one pending order from an open quote. | Buyer and creator (money) | P021 |
| F-C06 | Access grants and locked media: Request a short playback lease for an item they hold a right to. | Buyer and creator (money) | P022 |
| F-C05 | Receipts and restoring purchases: Read their own receipts with amount, date and item. | Buyer and creator (money) | P023 |
| F-C08 | Creator money and payables: Read payables by month with gross, deductions, pool and own share. | Buyer and creator (money) | P024 |
| F-C12 | Payment reconciliation: Run a scoped reconciliation for one provider, environment, merchant and currency interval. | Buyer and creator (money) | P025 |
| F-B13 | Scheduling and publishing: Schedule one release intent for an exact work revision and time. | Creator (teacher, series maker, club creator) | P026 |
| F-A01 | Guest discovery: Resolve a share token to a public preview as an anonymous visitor. | Everyone (guest, learner, viewer, member, creator) | P027 |
| F-B11 | Covers and discovery previews: Request a private cover candidate from a frame and crop for each placement. | Creator (teacher, series maker, club creator) | P027 |
| F-G23 | Release and regression checks: A reviewer files a finding against a journey with a reproduction reference. | Everyone, plus staff reviewers | P028 |
| F-G09 | Blocking across surfaces: Block one account from any surface using a reference bound to their own session. | Everyone, plus staff reviewers | P030 |
| F-G10 | Privacy choices and consent: Read the current decision and notice version for each optional purpose. | Everyone, plus staff reviewers | P030 |
| F-D03 | Proposing and publishing a class: Save a class draft with versioned terms. | Teacher and learner | P031 |
| F-D02 | Instructor profiles and evidence: Compare two approved explanations of one problem version in a stable order. | Teacher and learner | P032 |
| F-D18 | Teaching resources and downloads: Read the file list with sizes and a total before downloading. | Teacher and learner | P032 |
| F-D04 | Curriculum and mobile micro-lessons: Read the outline of their enrolled class at one fixed curriculum version. | Teacher and learner | P033 |
| F-D07 | Free and paid enrolment: Create one enrolment for a class or batch from a seat hold or a current offer. | Teacher and learner | P034 |
| F-B06 | Long vertical and horizontal video: Save a chapter map and close-up windows for their own video revision. | Creator (teacher, series maker, club creator) | P035 |
| F-B10 | Captions and transcripts: Create a caption track for a video in a chosen language. | Creator (teacher, series maker, club creator) | P035 |
| F-A07 | Home navigation and return paths: Resume the saved lesson question or episode from one strip above the tabs. | Everyone (guest, learner, viewer, member, creator) | P036 |
| F-A10 | Notifications and quiet hours: Set topic switches and quiet hours with an expected revision. | Everyone (guest, learner, viewer, member, creator) | P036 |
| F-D05 | Batches and timetables: Preview a bounded weekly timetable without reserving anything. | Teacher and learner | P038 |
| F-D06 | Seat inventory and fair waitlists: Hold one seat per batch for a bounded time without a charge. | Teacher and learner | P039 |
| F-D08 | Reminders and calendar export: Choose packing and join reminders for each enrolled session. | Teacher and learner | P040 |
| F-D09 | Classroom equipment checks: Run a local task sample with no network media connection. | Teacher and learner | P040 |
| F-D10 | Small interactive classrooms: Enter the live room of a session they are enrolled in, as a listener. | Teacher and learner | P041 |
| F-D12 | Questions and hand-raising: Queue one private question per intent for the teaching team of a live session. | Teacher and learner | P042 |
| F-D13 | Screen sharing and a teaching board: Freeze a copy of the shared board and draw privately on it. | Teacher and learner | P042 |
| F-D14 | Live classroom moderation: Pause their own participation and keep a booked review owed to them. | Teacher and learner | P043 |
| F-D15 | Weak connections and rejoining: Resume a class visit after a drop and see what changed in words. | Teacher and learner | P043 |
| F-D16 | Recording choices and consent: Record their own choice to include or exclude voice, camera or screen. | Teacher and learner | P044 |
| F-D17 | Class replay and mobile chapters: Read a replay's chapters and play the approved edition they hold access to. | Teacher and learner | P044 |
| F-D21 | Attendance and course completion: Read progress against the rules fixed at enrolment. | Teacher and learner | P045 |
| F-C09 | Payout holds and disbursement: Read their own payouts, their states and masked destination from any device. | Buyer and creator (money) | P047 |
| F-C10 | Refunds and affected rights: Open one refund case for chosen order lines of their own order. | Buyer and creator (money) | P048 |
| F-C11 | Disputes and chargebacks: See their own disputes with deadline, stage and held amount. | Buyer and creator (money) | P049 |
| F-C15 | Financial support and corrections: Open one case for a purchase in their own order history. | Buyer and creator (money) | P049 |
| F-C13 | Creator statements and fees: Read their own issued statement revisions for a month in INR. | Buyer and creator (money) | P050 |
| F-C14 | Spending limits and voluntary pauses: Set, read and change their own monthly limit in INR. | Buyer and creator (money) | P050 |
| F-D23 | Cancellations and make-up classes: Read their own remedy and what the cancellation left unfulfilled. | Teacher and learner | P051 |
| F-G15 | Administrator and reviewer access: Read only the narrowed view of a case they are assigned, within an active grant. | Everyone, plus staff reviewers | P052 |
| F-G01 | Community rules in practice: Read the active rules edition and any past edition by locale. | Everyone, plus staff reviewers | P053 |
| F-G17 | Help centre and support tickets: Open one private ticket and read its status and public replies. | Everyone, plus staff reviewers | P053 |
| F-G02 | Reporting and evidence: Save a report against a precise target and revision. | Everyone, plus staff reviewers | P054 |
| F-G04 | Multilingual review and moderation: Declare languages, update language and quoted ranges on their own report. | Everyone, plus staff reviewers | P055 |
| F-G05 | Creator notices and appeals: Read notices about their own work with rule, edition and deadline. | Everyone, plus staff reviewers | P055 |
| F-G03 | Urgent escalation and response: Mark their own report urgent and choose private updates. | Everyone, plus staff reviewers | P056 |
| F-G08 | Minors and exploitation response: Send a text-only concern with no login or age check. | Everyone, plus staff reviewers | P056 |
| F-E01 | Creating a drama series: Create a private series from a title, a language and a premise. | Viewer and series creator | P058 |
| F-E02 | Seasons, episodes and bonus material: Create seasons and add main, bonus, trailer or recap episodes to them. | Viewer and series creator | P058 |
| F-B12 | Music permission and attribution: Declare a music use on a work revision for a named surface. | Creator (teacher, series maker, club creator) | P059 |
| F-E08 | Series review before release: Submit a series or an episode and see each check result and the written reasons. | Viewer and series creator | P059 |
| F-C03 | One-time sales and season passes: Buy a fixed pass or one-time bundle from a confirmed quote. | Buyer and creator (money) | P060 |
| F-E05 | Episode samples and paid boundaries: Read which episodes of a season are free and which are paid. | Viewer and series creator | P061 |
| F-E03 | Continue watching and next episode: Resume an unfinished episode from the last accepted checkpoint. | Viewer and series creator | P062 |
| F-E07 | The vertical episode player: Play an episode full-screen, swipe to the next one, and resume from the saved second. | Viewer and series creator | P062 |
| F-E04 | Release calendars and spoiler controls: Read upcoming releases with a safe label for a series. | Viewer and series creator | P063 |
| F-E06 | The series page and trailer: Open a public series page, signed in or as a guest, through the app or a share link. | Viewer and series creator | P063 |
| F-E09 | The house series as the free hook: See the next scheduled house episode and its release time on Home. | Viewer and series creator | P064 |
| F-E10 | From an episode to a class: Link their own episode to their own class, with an optional timestamp. | Viewer and series creator | P064 |
| F-E11 | Series insight: completion and unlocks: Read daily starts, per-episode completion and drop-off for their own series. | Viewer and series creator | P065 |
| F-D11 | Large broadcasts and the live stage: Start a passive viewing session for a live broadcast they hold a grant for. | Teacher and learner | P067 |
| F-F01 | Creator memberships and tiers: Create a club and add tiers priced in ₹ per month. | Fan and club creator | P068 |
| F-F09 | Fan club content rules and review: Submit a club for review with a category and sample works. | Fan and club creator | P068 |
| F-C07 | Renewal, pause and cancellation: Read renewal state, access end and management route for their plan. | Buyer and creator (money) | P069 |
| F-F03 | The fan club page and joining: Read a public club page by handle or share link without an account. | Fan and club creator | P070 |
| F-B03 | Photographs and carousels: Create a photo set and add frames that point to owned media assets. | Creator (teacher, series maker, club creator) | P071 |
| F-F04 | Members-only posts and videos: Create a club post with text, photos or video and an audience of teaser, members or | Fan and club creator | P071 |
| F-F05 | Paid single videos: Buy one published video once at its current price and watch it in full. | Fan and club creator | P072 |
| F-F06 | Members' live: See scheduled lives on the club calendar and join by membership or a one-time | Fan and club creator | P073 |
| F-F07 | The benefits calendar: Set a promise as repeating items with due times. | Fan and club creator | P073 |
| F-F02 | Members-only creator channels: Create, hide and archive a channel in their own club. | Fan and club creator | P074 |
| F-F08 | Comments and creator broadcasts: Write and delete their own comments on content they can open. | Fan and club creator | P074 |
| F-F10 | Fan club insight: joins, churn and: Read daily numbers for their own club over any date range. | Fan and club creator | P075 |
| F-G06 | Copyright and takedowns: Send a takedown without an account and get a receipt. | Everyone, plus staff reviewers | P077 |
| F-G07 | Impersonation and synthetic media: Declare synthetic edits against a specific cut revision. | Everyone, plus staff reviewers | P078 |
| F-G24 | Targeted harassment and ragging: File a harassment case against a batch, room or comment scope. | Everyone, plus staff reviewers | P079 |
| F-G11 | Access, export and correction: Request a scoped export of their own categories in JSON or CSV. | Everyone, plus staff reviewers | P080 |
| F-G12 | Deletion, retention and legal holds: Read an itemised deletion preview before confirming. | Everyone, plus staff reviewers | P080 |
| F-G13 | Account takeover response: Report a suspected takeover and freeze sensitive actions on their own account. | Everyone, plus staff reviewers | P081 |
| F-G18 | Measuring outcomes: Staff read mature cohort outcomes for a purpose they hold. | Everyone, plus staff reviewers | P082 |
| F-G19 | Experiments and emergency controls: Read the layout they are assigned, stable across sessions and devices. | Everyone, plus staff reviewers | P083 |
| F-G20 | High-traffic release readiness: Staff queue a practice run against an isolated fixture and read its verdict. | Everyone, plus staff reviewers | P084 |
| F-G21 | Incident communication and service: Read the current verified status note with no account. | Everyone, plus staff reviewers | P085 |
| F-G22 | Backup and recovery: Staff read backup coverage for the database, media, keys and config. | Everyone, plus staff reviewers | P085 |
| F-A08 | Search across creators, classes and: Search creators, classes and series by original text and reviewed spelling variants. | Everyone (guest, learner, viewer, member, creator) | P087 |
| F-A09 | Private saves and collections: Save one reference to a visible creator, class, series or work. | Everyone (guest, learner, viewer, member, creator) | P088 |
| F-A11 | Accessibility and interface language: Store app language, caption languages, autoplay and reduced motion as separate | Everyone (guest, learner, viewer, member, creator) | P089 |
| F-A12 | Limited data and offline use: Request one offline download after seeing its exact size in bytes. | Everyone (guest, learner, viewer, member, creator) | P090 |
| F-B02 | Camera and recording permissions: Record or pick a clip and keep it private on their own device. | Creator (teacher, series maker, club creator) | P091 |
| F-B14 | Corrections, editions and deletion: Hide a work they have removal authority over. | Creator (teacher, series maker, club creator) | P092 |
| F-B15 | Creator studio and audience insight: Read daily views, plays and unlocks for a work they own or co-manage. | Creator (teacher, series maker, club creator) | P093 |
| F-D01 | Ask a peer to teach: Post an anonymous step request with one obstacle and a topic. | Teacher and learner | P094 |
| F-D19 | Assignments and private submissions: Freeze an uploaded draft as a numbered attempt and receive a receipt. | Teacher and learner | P095 |
| F-D20 | Peer feedback and practice quizzes: Submit a first answer and receive one stable follow-up question. | Teacher and learner | P096 |
| F-D22 | Office hours and short mentoring: Book one published slot for a named outcome. | Teacher and learner | P097 |
| F-D24 | Class reviews and learning outcomes: Answer the delayed question and add a private improvement note. | Teacher and learner | P098 |

## Phases
- **P001 · Preview proof and a safe freeze (POC)**
  - Proves NestJS, the worker, PostgreSQL, the new Expo Android app, the media edge, FFmpeg and token-checked playback in this pod without disturbing anything built.
  - Freezes the legacy app.
  - Spec: `try/P001/requirement.md`, `try/P001/journeys.md`.
- **P002–P006:** the foundation spines (monorepo and contracts, database, commands and jobs, test and evidence, the Android shell).
- **P007–P099:** feature phases and wave gates W1–W9, exactly as in `try/ROADMAP-100.md`.
  - Each later phase gets its own `try/P0NN/requirement.md` and `journeys.md` just before kickoff.
- **P100:** launch readiness, an Android release candidate and the owner's go/no-go.

## UI/UX Rules
- **Android first**: React Native (Expo).
  - Web (Next.js) is deferred (D-126).
  - iOS later, from the same code.
- **Every screen has five designed states:** loading, empty, ready, failed and access_changed, using the exact words printed on the Product book's Screens pages. Nothing fails silently.
- **Language:** English and Hindi, with fallback hi-IN to hi to en.
- **Accessibility:** TalkBack labels, 48dp targets, font scaling.
- **Lightness:**
  - parallel fetches, never waterfalls;
  - heavy modules (player, editor, live room, charts) load on demand;
  - virtualised lists.
- **Sign-out and account switch** clear drafts, pending uploads, caches, signed links and push tokens. A second account on the same phone sees nothing of the first.
- **Prices:**
  - always state the total, the term, what is included and the remedy before payment;
  - the unlock wall shows the price and the cheapest route.

## Integrations
| Need | Choice now | Owner item |
|---|---|---|
| Database | PostgreSQL (local in the pod for dev and tests) | Supabase Mumbai preview and prod projects (V-06) |
| API and worker hosting | Preview pod | Production near Mumbai (V-05) |
| Identity | A local OIDC issuer double (PKCE, nonce); adapter for Supabase Auth, Google OIDC or Keycloak | V-07 |
| Media | A private resumable edge, FFmpeg HLS, token-checked delivery; adapter for Mux or Cloudflare Stream | V-08 |
| Live rooms | LiveKit (dev server or double) behind one adapter | V-09 |
| Payments | Sandbox and test doubles only; the live adapter is disabled; Play Billing for in-app digital goods later | V-10 |
| Push notifications | Expo notifications (dev) | — |
| Android build | Emergent Publish to Play Store (EAS: AAB and APK) | Play Developer account and package name (V-12) |

## Edge Cases
These are the books' five ways to break every promise, which every feature must pass:
- a second account on the same device;
- a retry with the same Idempotency-Key;
- a lost connection after the server acted;
- an expired or revoked permission refused at read time;
- two actions racing (exactly one wins).

Plus a row-security test with the real app role and a forged claim, and a migration up/down test.

Money-specific cases:
- a late capture after a seat hold expired opens a remedy and never takes another learner's seat;
- a refund revokes only the right that its order line created;
- a dispute holds the payable;
- payouts come only from reconciled balances.

## Seed Data
- Synthetic only, for tests and preview (ED03 p041). The standard fixture:
  - one creator;
  - one buyer;
  - a second buyer on the same device;
  - one expired session;
  - one staff reviewer.
- Synthetic test clips for video and drama (the house series *The 8:17* uses placeholder cuts until real episodes exist, V-16).
- No real people, no real money.
