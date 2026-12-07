# Phase 1 blueprint (consolidated, 2026-12-07, D-119). Draft until the owner's PDFs

> **What this file is:**
> - It consolidates the owner's answers (D-111, D-116, D-117, D-118, D-119) into one canonical Phase 1 picture.
> - Where it differs from `14-central-features.md`, `16-mission-phase1-audit.md` or `15-roadmap-v2.md`, **this file wins.**
> - **Nothing is built from it until the owner's PDFs arrive** (D-116).
> - Labels: measured, inferred, proposed.

## 1. Mission in one line
An **opportunity platform for college students**:
- For one year a student showcases talent, in any format, free or paid. Only what they can do is judged, never their college, family or money.
- After that, Indian Tribe League owners may pick them as players.

## 2. Three kinds of people (owner, D-119)
| Tier | Who | Can do |
|---|---|---|
| **Member** | Anyone 18+, student or not | Watch, read, follow people and colleges, **comment**, vote, like, buy credits, gift, unlock, buy products and courses, join memberships and live classes. Gets a random Tribe at joining |
| **Verified student** | A member verified to a college (college email code or a reviewed college ID) | Everything a member can do, **plus** the members' space of their own College Channel, **plus dating** (opt-in lane), **plus** applying for Professional |
| **Professional** | A verified student whose Professional application was approved | **The only tier that can post anything:** every Work format, threads, shop listings, memberships, courses, live classes. **Appears on leaderboards.** Earns |

- **Owner:** "Without a professional account, nobody can post anything. They can just date or consume and comment."
- **Owner:** non-students may only watch, follow, buy and support. Creating, selling and leaderboards are for students only.
- **Chief Administration:** the owner is the permanent head of the administration of every college. In Phase 1 the Chief Administration (the owner, plus staff the owner names) runs all College Channels and decides Professional applications. Per-college administrations, the 12 seats and elections come **later**, under the Chief.

## 3. Verification and Professional activation (proposed)
1. **Join:**
   - email code or Google (built, T8);
   - date of birth, strictly 18+;
   - a **random Tribe** assigned at once, balanced across the platform and permanent.
2. **Verify as a student:** pick the college from the registry, then either the college email code (D-05) or a **college ID upload** reviewed by the Chief Administration. The ID image is kept in the private encrypted store (T16) and deleted after the decision.
3. **Apply for Professional:**
   - "proper verification, like college ID" (owner);
   - the ID must be current, and a live selfie must match the ID photo (a reviewer judges, with no face-recognition vendor in Phase 1);
   - the creator picks their top categories.
   - **The Chief Administration decides within 7 days.**
4. **Activation fee:** D-111 says one India-wide fee, paid to Tribe. **Re-confirm it with the PDF.** The pipeline supports it either way.
5. **Payout KYC (PAN and bank)** comes only when withdrawals open, through Razorpay (later).

## 4. What a Professional can publish: one Work model
| Format | Notes |
|---|---|
| Photo / carousel | Instagram-class |
| Short (vertical, ≤ 3 min) | Reels and shorts |
| Video (horizontal, long) | YouTube-class |
| Article | Rich text |
| **Series → episodes** | Vertical dramas (and horizontal). The first N episodes are free, and the rest unlock with credits (the market norm, measured) |
| Course (recorded) | ClassPlus-class: modules, progress |
| Live class | Scheduled, capacity, paid or free (D-13 provider) |
| **Thread** (Reddit-class) | Posted in a community. Everyone can reply and vote |
| Membership post | Paid community, fan-membership style. **Never explicit** (IT Act 67/67A) |
| **Product listing** | **Two-minute shop:** a photo, a price, a description. **Digital** (a file through a purchase-bound grant) or **physical** (seller-shipped through Shiprocket, or print-on-demand through Qikink for t-shirt ideas) |

- **Each Work has:**
  - 1–5 categories out of 30 (§7), one of them primary;
  - an audience;
  - access: free, credits-unlock, membership, or purchase;
  - attribution: the Professional, with their college shown.
- **"Drive"** is used **only** for an item entered into the League bazaar (later). It is never a general name (owner).

## 5. College Channel: complete in Phase 1, run by the Chief Administration
- **Two faces:** a public face for anyone, and a members' space for that college's verified students.
- **Follow:** members follow other colleges' channels. The home feed = own college + followed colleges + followed people.
- **Sections (proposed full set):**

  | Section | Content | Who posts |
  |---|---|---|
  | Announcements | Official posts | Chief Administration |
  | Academics | PYQs, notes, PYQ analysis, free or sold | That college's Professionals |
  | Events and fests | Events, RSVP under capacity | Chief Administration (and Professionals, for their own events) |
  | Opportunities | Internships, jobs, gigs, competitions | Chief Administration (organisations later) |
  | Conversations | The college's Reddit-class community | Professionals start threads; members reply and vote |
  | Talent board | The college's top Professionals on both boards | Automatic |
  | Professionals | Directory of the college's Professionals | Automatic |
  | College leaderboards | Top Supported and Top Talent, inside the college | Automatic |
  | Dating | The entry to the opt-in lane | Verified students |
  | Tribe | Counts of the college's members per Tribe (badge only for now) | Automatic |
  | Confessions | **Open point** (§10) | — |
  | Clubs | **Open point** (§10) | — |

## 6. Conversations (Reddit-class)
- **Communities:**
  - one per college (in its channel);
  - one per category (30);
  - Tribe communities later.
- **Threads:** started by Professionals only (owner: everyone else only comments).
- **Replies and votes:** nested replies, up and down votes, and sorts by Hot, New and Top.
- **Ranking:** Lemmy's formula (measured, web). It is log-scaled so the first votes count as much as later ones, with time decay. That suits "equal opportunity" for newcomers.
- **Safety:** reports reach the Chief Administration and the platform's T&S floor (built, T19–T21).

## 7. Fields and categories: 15 × 2 = 30
- The owner's 7 fields are kept, and E3 proposes 8 more. The table is in `16-…` §2.2.
- **Final list to be confirmed with the PDF.**

## 8. Leaderboards: two boards, one season of 1 year (owner, D-119)
- Only **Professionals** (verified students) are ranked.
- **Views:** per category, rolled up per field, and shown nationally, per college and per Tribe.

**8.1 Top Supported** (D-117, unchanged):
- the sum of **settled credits** received (gifts plus paid unlocks);
- a multi-category Work splits its credits equally;
- refunds remove credits;
- on a tie, whoever reached the total first ranks higher.

**8.2 Top Talent** ("money will not win, hard work will win"). **No money input at all.** Proposed components, each shown openly to the creator:

| Component | Counted as |
|---|---|
| Reach | Unique viewers who **really watched or read** (for example ≥ 50% of a video, ≥ 20 s on an article). One per viewer per Work |
| Growth | Net followers gained in the season |
| Community | Net votes on their threads and replies, log-scaled |
| Learners | Ratings from **verified buyers** only, as a Bayesian average, so 3 five-star ratings don't beat 300 at 4.8 |
| Consistency | Weeks in the season with at least one new Work |

- **Dampening:** each viewer or voter's effect on one creator is log-capped. Self-views, linked accounts and bot patterns are excluded (T21 abuse signals).
- **Normalising:** each component is normalised **within its category**, so a niche category is never buried by entertainment.
- The weights live in one registry. **The owner sees and approves the weights before the season starts.**
- **League owners see both boards** (owner). League Tribe standings use effort (later).

## 9. Money (closed loop, provider-agnostic; no live money until the owner says so)
- **Credits:**
  - bought in small packs: in the app through **Google Play Billing** (India alternative billing allowed at a 4% lower fee), on the web through **Razorpay**;
  - spent on gifts and on unlocks of digital Works;
  - buyers never cash out, and credits never trade person to person.
- **Memberships:** recurring. Play subscriptions in the app, UPI AutoPay through Razorpay on the web.
- **Physical products:** priced in INR, paid through Razorpay. Allowed in the app because Play Billing does not cover physical goods (measured).
- **Creator earnings:**
  - the creator's share of gifts, unlocks, products and memberships;
  - held, then available;
  - payouts after KYC.
- **Taxes:** GST, TDS 0.1% and TCS 0.5% are recorded, with a CA sheet.
- **Until the owner approves live money:** a **preview-only TEST provider (MOCKED)**, with the production flag closed (D-114).
- **Legal opinion before live money:**
  - Online Gaming Act 2025 / Rules 2026 (closed loop, no credit-funded prize pools);
  - RBI PPI (in-app currency excluded under the 2026 draft);
  - E-Commerce Rules (seller details; dark patterns, from 2027-01-01).

## 10. Open points to confirm with the PDFs (E3 will ask; nothing is assumed)
1. **Teachers.** The first message said teachers can take classes. D-119 says only students create. Are teachers excluded, or a separate verified Professional kind?
2. **Activation fee** for Professional: still one India-wide fee (D-111)? How much, and is it one-time or yearly?
3. **Confessions.** Posting is Professional-only, but confessions are anonymous posts. Allow verified students to confess (pre-moderated), or drop confessions?
4. **Clubs** inside a College Channel: who runs them, if per-college administrations come later?
5. **Dating:** verified students only, as proposed for safety (non-students excluded)? Keep D-09's rules (block wins, women send the first message)?
6. **Comments and votes from non-students:** allowed on everything, or only outside College Channel members' spaces?
7. **Final 30 categories.**

## 11. Phase 1 build order (draft; final after the PDFs, each unit a small pocket set)
1. Finish **Tribe 21**: P4c, the independent test, the T21-C1 cut, the web mirror. Then **TH1** (test hygiene), then **Tribe 22** (privacy rights, plus the retention hook for money records).
2. **Join v2:** 18+ DOB, Tribe assigned at joining (21, balanced, permanent), the member tier.
3. **Colleges:** registry, student verification (email code or ID review), follow colleges.
4. **Shared contracts v2:**
   - `authority`, with the **Chief Administration** scope now and per-college seats able to plug in later;
   - policy scopes;
   - trust keys (`professional.*`, `dating.*`);
   - safety scope;
   - money type.
5. **Professional accounts:** application, ID and selfie review, a 7-day decision, revoke and appeal (the fee follows the PDF).
6. **Design System v2 (27A)** before any content screen.
7. **Works core:** drafts, publish, edit and delete, categories (≤ 5 of 30), access, attribution.
8. **Media pipeline:** photo CDN, plus the video provider (D-12) for shorts and long video. Signed playback.
9. **Feed and profile:** own college, followed colleges, followed people. Comments, likes, votes.
10. Articles; **Series and episodes** (vertical dramas).
11. **College Channel complete** (§5), with Chief Administration tools.
12. **Conversations** (Reddit-class communities).
13. Search and notifications.
14. **First APK**: the owner on a real phone.
15. **Credits** (TEST provider, MOCKED), gifts, unlocks, the earnings ledger.
16. **Leaderboards:** Top Supported and Top Talent, seasons.
17. **Shop:** digital and physical, with Shiprocket and Qikink seams (MOCKED until keys).
18. Memberships (paid community, paid posts).
19. Courses (recorded) and live classes (D-13).
20. **Dating lane** (opt-in, verified students).
21. **Payouts and Razorpay live** (the owner's approval sheet). Store billing live.
22. The **web mirror** per wave. Audits.

- **Later, beyond Phase 1:**
  - per-college administrations (12 seats, elections, recall) under the Chief;
  - Tribe features (Tribe feed, boosts, mentoring);
  - the **Indian Tribe League** (Drives bazaar, franchise owners, seasons);
  - organisations ("biz");
  - games and tools.

## 12. Architecture: additive, with no rewrite (the audit in `16-…` §4–5 stands)
- **New for this blueprint:**
  - an orders and logistics seam (Shiprocket, Qikink);
  - a community and threads module with ranking;
  - a leaderboards engine (two boards, seasons, normalising);
  - the dating lane module;
  - Tribe assignment at **joining** (it was at verification);
  - an ID and selfie review queue (private storage).
- **Unchanged:** Tribes 1–21 are reused. DB changes are additive. Media delivery needs the CDN and provider path (measured gap).
