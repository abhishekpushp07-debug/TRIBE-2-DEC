# Central features: design and logic (owner direction 2026-12-07, D-111 to D-115)

> **Status: planned only, no code.**
> - Claim labels: **measured** (read from code or a source), **inferred** (reasoned), **proposed** (E3's design under delegation, D-41).
> - Owner sign-off still needed for: price, commission, live money, legal and tax items, and providers.
> - The order of work is in `15-roadmap-v2.md`.

## 0. The owner's words, read with logic
| Owner said | What it means (E3's reading) |
|---|---|
| "Only fans module" | Not adult content, which is illegal under IT Act 67/67A and banned by payment providers (measured, web). It is a **professional / creator layer**: classes, live classes, video classes, notes, skills, 1:1 consults and calls, memberships for fans, art and dance showcases and shorts. "biz + fans + ClassPlus + YouTube + Instagram, all four" |
| "Thrive" | A typo for **Tribe**. The app stays **Tribe**. The league is the **Indian Tribe League** |
| "Checks very limited, 18+, independence" | **Freedom by default, law at the floor.** The platform is strictly 18+ |
| "Permission only from college administration" | A college's administration is the only gate to a **Professional** account. The platform never grants one directly |
| "12 members … 1 replaceable … 11 by voting … 4 years max" | 11 seats elected by verified students, plus 1 **Tribe Steward** seat appointed and replaceable by the company. Each person serves 4 years at most (proposed, §3.1) |
| "Don't call it page" | It is a **College Channel**. "Page" is never used for a college |
| "Tribes = Param Vir Chakra heroes; count = number of winners" | **21 Tribes** today, one per recipient (measured, MoD list, 2026-12). A new award adds a Tribe |
| "Tribes randomly distributed; each college has all" | Each student gets a **permanent, balanced-random Tribe identity** inside their college |
| "I will be BCCI, tribes my IPL teams" | **Later:** the Indian Tribe League. Tribes become franchises that owners buy. Owners scout talent through showcases and compete in seasons |
| "Firstly: college, channel, administration, opportunities, showcasing, running channels, classes, online personality" | This sets the **order of work**. The League comes after |

## 1. Principles (every pocket is checked against these)
1. **Freedom by default, law at the floor.**
   - Only three checks exist:
     - who you are (college verification and 18+);
     - permission to earn (college administration);
     - the legal floor (child safety, sexual content, non-consensual imagery, threats, fraud, court and government orders).
   - The floor is platform-only. It is never delegated and never weakened.
2. **Colleges govern themselves.** An elected administration runs the College Channel. The platform supplies the tools, transparency and the floor.
3. **Separation of powers.** Each power has one scope, and no one holds another's power:
   - platform staff (safety, legal);
   - the operator (registry, Stewards, price registry);
   - the college administration (its channel);
   - Professionals (their own storefront);
   - franchise owners (their franchise, later).
4. **Money stays on the platform.**
   - Every rupee goes through one ledger, in integer paise (golden rule 8).
   - Off-platform payment steering is a reportable offence. It protects buyers from scams and keeps the ledger whole.
5. **Identity is fair and permanent.** A Tribe identity is never bought, chosen or switched.
6. **Lean and canonical.** One module owns each concept, and everything else asks it (§8).

## 2. College Channel (one per college)
- **Creation:** the channel is created automatically when the operator adds a college to the registry. The college keeps one stable ID, with aliases and the similar-name trap (T23 plan).
- **Two faces:**
  - **Public face**, for anyone: name, about, public showcases, public events, the public Professionals directory.
  - **Members' space**, for verified members of that college only.
- **Sections** come from a registry, so new kinds plug in later ("I cannot even name them"). The administration turns them on and orders them. Each section has its own portfolio permission, audience and moderation route:

  | Section | What it holds | Run by (portfolio) |
  |---|---|---|
  | Announcements | Official posts | Communications |
  | Academics | PYQs, notes, question banks, syllabus. Submitted by members, approved, versioned, withdrawable, virus-scanned. No pirated books | Academics |
  | Events and fests | Events, RSVP under capacity, attendance. Paid tickets come later, through the ledger | Events and Clubs |
  | Clubs and societies | Sub-channels with their own leads, approved by the administration | Events and Clubs |
  | Confessions | Pseudonymous and pre-moderated. Authorship is sealed and **platform-only**: admins never unmask | Confessions |
  | Opportunities | Placements, internships, college gigs | Opportunities |
  | Talent board | Featured students, opt-in only | Culture and Showcase |
  | Professionals | The college's approved Professionals | Professionals |
  | Tribe chapters | The college's 21 chapters and their standings | Tribes |
  | Polls and grievances | Administration polls; student grievances to the administration | Grievances |
  | Charter | The channel's rules, within platform rules | Whole panel |
  | Elections | The election centre (§3.2) | Platform-run |

## 3. College Administration (12 seats)
### 3.1 Seats and terms (proposed under delegation; one registry, so any of it can be retuned)
- **11 elected seats:**
  - Only **verified current students** of that college vote and stand (owner).
  - Teachers, staff and alumni neither vote nor stand.
- **1 Tribe Steward seat:**
  - Appointed by the company and **replaceable at any time** (two-person operator review). This is the owner's "one replaceable member".
  - Why (inferred): it gives every college a compliance and bootstrap link to the company, while 11 student seats keep control with the students.
  - The Steward holds the Compliance portfolio and cannot outvote the students.
- **4 years at most per person,** in total, which matches a degree length and prevents entrenchment.
- **A seat ends early on:**
  - graduation or leaving the college;
  - resignation;
  - a recall vote;
  - removal by platform safety for serious violations;
  - 60 days inactive, followed by a 2/3 panel vote declaring the seat vacant.
- **Bootstrapping a new college:**
  1. The Steward is appointed and invites up to 11 **Interim** members, all verified students and labelled "Interim".
  2. The first election starts automatically once the college has ≥ 100 verified students **and** 60 days have passed since founding.
  3. Interim terms end at the first certified result.
- **Small colleges:** a seat stays vacant when there are fewer candidates. Quorum is a majority of filled seats.

### 3.2 Elections
- **Method: SNTV.** Each voter picks one candidate, and the top N win N seats.
  - Why: one tap on a phone, no faction sweep (unlike block voting), and minorities get represented.
- **Eligibility snapshot:**
  - a voter or candidate must have been verified at least 14 days before nominations close, which stops sign-up surges;
  - they must hold no active restriction on `governance.vote` or `governance.stand` (new trust capabilities).
- **Secret ballot:**
  - The ballot box stores only the election, candidate and a random ballot ID.
  - The voter roll stores only the election, voter and time.
  - The two are **never joinable**, the same sealed discipline as confessions.
  - There is no receipt that reveals the choice, which blocks proof-of-vote buying.
- **Tally and certification:**
  - Validity floor: max(25, 5% of eligible) ballots, otherwise one re-run, and the re-run is valid as is.
  - Ties are broken by a recorded verifiable random draw.
  - A 48 h challenge window follows. Challenges go to the platform's independent reviewer (T20 machinery).
  - Then the result is certified.
- **Recall:**
  - A petition by ≥ 10% of eligible students (at least 20) triggers a recall vote within 14 days. "Remove" must beat "keep", under the same validity floor.
  - A 2/3 panel vote can suspend a member pending that vote.
- **Campaigning:** an equal statement for each candidate, shown in a random order per viewer. No paid promotion. Vote-buying is a reportable safety category.

### 3.3 Powers, portfolios, limits
- **Portfolios** are assigned by panel majority: Communications, Academics, Events and Clubs, Confessions, Opportunities, Professionals, Culture and Showcase, Tribes, Grievances, and Compliance (Steward).
- **How decisions are made:**
  - **Daily actions:** one portfolio holder acts, and the action is logged.
  - **Motions:** a majority of filled seats. **2/3** for charter changes, suspending a member, and delegating moderators.
  - **Delegation:** the panel may appoint section moderators (verified students), with a scope, an expiry of 1 year at most, and revocation.
- **Hard limits** (the server enforces these, not the UI). An administration can never:
  - read DMs, reporter identities, sealed confession authors, ballots, or payment and KYC data;
  - remove anyone from the college, because membership is verification. It can only moderate channel content, or apply **channel-scoped** restrictions with an expiry and an appeal;
  - override a platform safety decision, a legal hold or an appeal outcome;
  - **ask for or take money for any approval.** That is a reportable offence and escalates automatically.
- **Transparency log:** every administration action is visible to the college's members, aggregated where a person could be identified.
- **Appeals:** any administration decision about a person goes to the platform's **independent reviewer**: a refused Professional, a removed post or a channel restriction. The reviewer is never from that college's panel (T20 model).

## 4. Professional accounts (permission to earn)
- **Who can apply:**
  - any verified member of a college (student, teacher or faculty, staff, alumni);
  - aged 18+;
  - with no restriction on `professional.apply`.
- **Flow (approve first, then pay):**
  1. Apply: category, intro and sample showcase.
  2. The Professionals portfolio holder decides (approve, or refuse with a reason from the vocab) within **7 days**. Otherwise it goes automatically to the full panel, so there is no pocket veto.
  3. Pay the **India-wide activation fee, to Tribe** (owner).
  4. Activated: the Professional badge appears and the storefront unlocks.
  - Why this order: nobody pays for a refusal, so no refunds are needed.
- **Conflict of interest:** a panel member never decides their own application or a declared relative's.
- **Status is the person's:**
  - It survives graduation, becoming alumni, and transfer. The new college's administration is notified and may review it, but only for cause.
  - Revocation is for cause, with an appeal. Platform safety can separately restrict `professional.sell`.
- **Price and period:** the registry supports one-time or periodic. **The owner sets the value** before launch. Preview uses a labelled placeholder.

## 5. Earning (the creator economy)
| Offering | What it is | Needs |
|---|---|---|
| Digital products | Notes, e-books, art, presets. Downloaded through storage grants bound to a purchase | Storage (T16), money core |
| Memberships ("fans") | Monthly tiers: exclusive posts and shorts, members-only chat. **Never explicit** | Money core, social graph |
| Video courses | Modules, progress, enrolment-gated (YouTube and ClassPlus class) | Video provider D-12 |
| Live classes | Scheduled, capacity, live, emergency stop, replay only with consent | Live provider D-13 |
| 1:1 sessions | Chat consult, audio call, video call. Availability and buffers in IST, booking, reschedule rules | RTC (D-13), money core |
| Showcases, shorts, posts | Free, and the growth funnel | Media phases |
| Tips (proposed) | Support a performer | Money core |

- **Buyers:** verified members of every college first. Opening to **public 18+ learners** is a later flag and an owner decision.
- **The money pipeline, built before any gateway (owner: "Razorpay abhi mat lagana"):**
  1. Price registry → order → checkout intent → **payment provider seam** (T7).
  2. Today the seam has a **preview-only TEST provider, clearly MOCKED**, which simulates paid, failed and pending webhooks.
  3. → Ledger → entitlement granted (access to the course, the activation, a membership).
  4. **The production flag stays closed** until Razorpay is connected, with the owner's approval for a paid provider and live money.
- **Ledger:**
  - Double-entry. **One document per journal entry, with balanced legs**, which fits D-01's single-document atomicity on standalone preview Mongo (inferred).
  - Postings are idempotent (T11), and events are IDs-only through the outbox (T13).
  - States: pending → held → available → paid out. Refunds and chargebacks post reversing entries.
  - Platform commission is a registry value, **set by the owner.**
- **1:1 escrow logic:**
  - Payment is captured at booking.
  - It is released to the creator after completion, or automatically 24 h later with no dispute.
  - No-show and reschedule rules are shown before payment.
- **Payouts (with Razorpay, later):**
  - Creator KYC (PAN and bank) through the provider.
  - Tax records: e-commerce TDS of 0.1% (Income-tax Act 2025, with a ₹5 lakh threshold for individuals with PAN), and GST TCS of 0.5% (CGST s.52, operator registration required). Measured from the web 2026-12. **A CA signs off before live money.**
- **Consumer law:** E-Commerce Rules, including the 2026 amendment (dark patterns, price disclosure) in force 2027-01-01, a grievance officer, and a refund policy shown before payment (measured, web).
- **Call safety:**
  - Both parties are verified adults, and calls join only in-app.
  - Report, block and end are available in the call.
  - **No recording unless both consent,** with a visible indicator.
  - Only metadata is kept.
  - A report escalates to the platform's severity lanes. Repeated reports restrict `sessions.host`.

## 6. Showcase, online personality, opportunities
- **Showcase (every verified member):**
  - headline, skills, projects (media and links), achievements and certificates, experience, highlights and reels, art, dance and performance media;
  - each item has its own audience (the T17 per-field model);
  - an "available for opportunities" toggle, and later "available for the League".
- **Online personality:**
  - a public profile link (public eligibility after verification);
  - badges: verified college, Tribe and Professional.
- **Opportunities:**
  - **Phase 1:** college-posted, in the channel section.
  - **Phase 2: verified organisations ("biz")**, verified by domain email or CIN/GST (an owner decision at that phase), posting across colleges.
  - **Types:** internship, job, freelance gig, brand collab, hackathon or competition, scholarship, campus ambassador, volunteering, event crew.
  - Students apply with a **showcase snapshot**.
  - **No "pay to apply"** (a scam pattern), stipends must be shown, and a report option is always present.

## 7. Tribes and the Indian Tribe League
- **21 Tribes, one per Param Vir Chakra recipient** (MoD list; 14 posthumous, 3 living; measured, web, 2026-12):

  | | | |
  |---|---|---|
  | Maj Somnath Sharma | L/Nk Karam Singh | 2/Lt Rama Raghoba Rane |
  | Nk Jadunath Singh | CHM Piru Singh | Capt Gurbachan Singh Salaria |
  | Maj Dhan Singh Thapa | Sub Joginder Singh | Maj Shaitan Singh |
  | CQMH Abdul Hamid | Lt Col A B Tarapore | L/Nk Albert Ekka |
  | Fg Offr Nirmal Jit Singh Sekhon | 2/Lt Arun Khetarpal | Maj Hoshiar Singh |
  | Nb Sub Bana Singh | Maj R Parameswaran | Lt Manoj Kumar Pandey |
  | Gdr Yogendra Singh Yadav | Rfn Sanjay Kumar | Capt Vikram Batra |

  The display form (for example "Tribe Batra") is decided at T25, with tribute text from official sources.
- **Legal and respect:**
  - The Emblems and Names Act 1950, Schedule item 10, protects the **medal's name and image** in trade (measured, web). Tribe never uses the medal image or the award name as branding.
  - The award is named only in factual tribute text, pending legal review.
  - **Before production:**
    - a legal opinion;
    - the families' and the living recipients' consent is advised;
    - abuse of a hero's name becomes a moderation category.
- **Identity:**
  - At a student's first verification, the student is placed uniformly at random among the Tribes with the **fewest members in that college**, so each college's chapters stay balanced.
  - The identity is **permanent**: it survives transfer and graduation, and alumni keep it.
  - It is never chosen, bought or switched. Only an audited operator correction can change it.
  - Students only. Teachers can become "mentors" later.
- **A new award:**
  - The operator adds a Tribe (two-person review, effective-dated).
  - Balanced assignment fills it naturally. Existing members never move.
- **Chapters:** a college × Tribe pair. These give intra-college pride and cross-college Tribe communities.
- **Indian Tribe League (later stage; `15-roadmap-v2.md`, Stage 7):**
  - The company (the "BCCI") owns the league and the 21 franchises. Owners buy franchise rights through off-platform contracts (legal).
  - Franchise owners get a console: scouting from opt-in showcases, roster selection, seasons, competitions (talent, skill, sport, quiz, esports, creative), standings, prizes and sponsorship through the ledger.
  - A Tribe's members are its natural fan base.
  - **Proposed default:** a franchise recruits from **its own Tribe's members**. The owner then invests in their own students (classes, scholarships), which keeps the random identity meaningful. The open-auction alternative is decided at League kickoff.

## 8. Architecture fit: is the foundation good enough?
**Verdict: yes. No rewrite, and no return to Tribe 1.**
- Tribes 1–21 are domain-agnostic foundations: identity, schema ledger, API protocol, outbox, contracts, storage, policy, safety, trust. Each was read against this design (measured, code, 2026-12-07).

| Area | Fact | What changes |
|---|---|---|
| Audience policy (`modules/policy/lattice.py`) | The chain Owner < Recipients < Campus < Tribe < Invited campuses < Public, where a wider level **includes** every narrower one. The Tribe comes from the person (`providers.py`), not the college (measured) | The new Tribe = own campus ∪ Tribe-mates nationwide, which **still fits** the inclusive chain. Additive: a **Chapter** level (campus ∩ Tribe), plus typed scopes for channel members, a section audience, and **purchase entitlement** (buyers of an offering). One shared-contract pocket (amends D-07) |
| Trust (`modules/trust`) | A capability registry with restrictions (negative) and one publication entitlement gate (measured) | New keys: `governance.vote`, `governance.stand`, `professional.apply`, `professional.sell`, `sessions.host`, `opportunities.post`. A positive grant, "Professional active", feeds `trust.entitlement` |
| Safety (`modules/safety`) | Global staff granted by the CLI, live access (T20 P1), independent appeals (measured) | Cases gain a **scope**. Channel content at S2/S3 goes to that college's queue. S0, S1 and L stay platform-only. Administration decisions are appealed to the platform reviewer |
| **New `authority` module** | — | The one answer to "who holds what power, where, until when": seats, Steward, portfolios, delegations, operator. Each grant has a scope, a term, a source (certified result or appointment) and an expiry. It is checked live |
| **New money core** | Golden rule 8 already says integers | Paise type, price registry, orders, journal ledger, provider seam with the TEST provider, reconciliation |
| Storage (T16) | Scoped grants (measured) | Paid downloads become grants bound to a purchase entitlement. Fits as is |
| **Erasure (T22, next)** | Not built yet | **Forward hook required now:** modules register retention classes. Money records are `retain` (tax law), election aggregates are kept, ballots are never linkable. T22 must ship this hook so money and governance plug in later without reopening T22 |
| Identity (T8–9) | Accounts carry no age (inferred) | An **18+ gate at onboarding** (date of birth; under-18 refused, with no child data kept). The 2 real accounts are prompted once. D-10's general age rule moves to T23 |
| DB (D-01) | Preview is a standalone Mongo without multi-document transactions; production is a replica set (measured, STATUS) | Ballots, tallies and journals are all designed single-document-atomic. Fits |
| Providers | D-12 (video) and D-13 (live) are open | Needed earlier: video courses, live classes and 1:1 calls. Ready-to-sign sheets come at those phases |

**Retired (plan only, never built):**
- "exactly 12 Tribes";
- college → Tribe mapping;
- moving a college between Tribes;
- Tribe-level file resources (Academics now lives in each channel);
- "college Pages".

## 9. Edge cases the phases must cover (assertions go into each phase's journeys)
- **Elections:**
  - a sign-up surge just before nominations (snapshot);
  - one candidate for 3 seats;
  - a tie at the last seat;
  - a candidate restricted mid-election;
  - a candidate who graduates before certification;
  - a voter who transfers mid-election;
  - a recall raised during an election;
  - a college with 0 candidates;
  - turnout below the floor twice.
- **Administration:**
  - a member approving their own Professional application;
  - a pocket veto (the 7-day automatic escalation);
  - a panel trying to unmask a confession (refused, and logged);
  - a request for a bribe (reported, escalated);
  - all 11 seats vacant at once (the Steward runs an emergency interim, and an election is forced).
- **Professionals:**
  - refused, then reapplying (cooldown);
  - approved but never paid (the approval expires);
  - payment pending forever (reconciled);
  - paid twice (idempotent: one activation, one refund);
  - a transfer to a college whose panel dislikes them (review only for cause).
- **Money:**
  - a webhook arrives before the client returns;
  - duplicate and out-of-order webhooks;
  - a refund after payout (the creator balance goes negative and is recovered from the next earnings);
  - a booking slot sold twice (capacity lock: exactly one);
  - IST midnight boundaries.
- **Tribes:**
  - two students verified at the same instant in the same college (still balanced);
  - a new Tribe added mid-semester;
  - a hero's name used abusively.
- **18+:**
  - a 17-year-old fresher (refused kindly; may return at 18);
  - a date of birth edited later (refused; correction goes through support).

## 10. Owner sign-off sheets (prepared at their phase; never faked)
- **Activation fee:** amount and period.
- **Commission:** percentage.
- **Razorpay:** the owner's company account and KYC.
- **Tax:** GST registration and a CA review of TDS and TCS.
- **Legal:** an opinion on the Tribe names and tribute (with family consent).
- **Organisations:** the verification method.
- **Learners:** opening to public learners.
- **League:** franchise contracts.
- **Providers:** D-12 video and D-13 live/RTC.
