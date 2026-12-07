# Requirements: Tribe (with linked AItools)

> **Status (2026-12-07):**
> - **⚠ The Phase 1 mission was restated by the owner (D-116 to D-119).** The current canonical picture is `plan/tribe/17-phase1-blueprint.md`. Where this overview differs, the blueprint wins. **Work is stopped until the owner's PDFs arrive.** This overview will be rewritten once they do.
> - Tribe 1–20 completed (latest preview release T20-C1). Tribe 21 in progress. Resume point: `HANDOFF.md`.
> - **Roadmap v2** (owner direction, D-111 to D-115) re-plans Tribe 22 onward around the central features:
>   - design: `plan/tribe/14-central-features.md`
>   - order: `plan/tribe/15-roadmap-v2.md`
> - **Sources:** four owner-supplied books (`plan/README.md` §4), plus the owner's direction of 2026-12-07, which wins where the two differ. Owner choices: `plan/02-decision-register.md`.

## Core Value
Tribe is India's verified, **18+, college-first platform for getting ready for professional life**.
- **Every college runs itself.** It has its own **College Channel**: announcements, academics and PYQs, events, clubs, confessions, opportunities, talent. An administration of 12 runs it: 11 seats elected by its verified students, plus 1 Tribe Steward.
- **Every student has a permanent Tribe identity.** It is one of **21 Tribes named after India's Param Vir Chakra heroes**, assigned at random and balanced inside each college.
- **Students build an online personality and earn.** They showcase talent, find opportunities, and, once their college administration approves them as **Professionals**, earn by teaching and performing: classes, live classes, video courses, 1:1 consults and calls, fan memberships, digital products and shorts.
- **One platform for all of it:** Instagram + YouTube + ClassPlus + fan memberships + "biz", all college-verified.
- **Later:** the **Indian Tribe League**, where the 21 Tribes become franchises that owners buy. Owners scout talent and compete in seasons.

**How it stays safe:** freedom by default, law at the floor (`14-central-features.md` §1).

Built **mobile first (Expo)**, then the web (React) on the same backend. **AItools** is a separate project, reached through a link.

## Personas & Roles
| Persona / role | What they need |
|---|---|
| Guest / prospect | A college's public face (public showcases, events, Professionals). No members' space |
| Under-18 visitor | A kind refusal. No account and no data kept. Can return at 18 |
| Pending member | Verification progress and safe features only |
| Verified student | Members' space of their College Channel, Tribe identity, showcase, opportunities, voting and standing for administration, applying to be a Professional |
| Verified teacher / staff | Members' space, applying to be a Professional. No vote, cannot stand |
| Alumni | Keeps their Tribe identity, showcase and Professional status. No vote |
| Fresher without campus email | An alternate proof route with human review |
| College Administration member (11 elected) | Runs portfolios in the College Channel. Bound by hard limits, a transparency log and appeals |
| Tribe Steward (1 per college) | The company-appointed, replaceable seat. Compliance, bootstrapping, the interim panel |
| Club lead / section moderator | Delegated, scoped and expiring powers inside the channel |
| Professional | Storefront and offerings: digital products, memberships, video courses, live classes, 1:1 sessions. Earnings and payouts |
| Learner / fan / buyer | Discover, buy, attend, join memberships. Verified members first; public 18+ learners later (owner decision) |
| Organisation ("biz") | A verified company, startup or NGO. Posts opportunities across colleges, hires talent |
| Franchise owner (League, later) | Owns a Tribe franchise: scouting, rosters, seasons |
| Trust & Safety staff (platform) | The legal floor: S0, S1, L, appeals, legal holds. Never delegated |
| Platform operator | College registry, Steward appointments, add-a-Tribe, price registry (two-person rule where sensitive) |
| Opted-in verified adult (dating lane) | Closed, separate lane (D-09) |
| Founder / owner | Decisions, approvals, prices, budgets, release scope |
| Support / review engineer | Reproduce, audit and hand over from the evidence alone |

## Features
- IDs are immutable (golden rule 8).
- A feature that no longer exists is marked **Retired**, with its replacement named.
- The order follows roadmap v2.

| ID | Feature | Persona | Phase |
|---|---|---|---|
| F-1 | Baseline, evidence harness, synthetic fixtures, decision ledger | Owner | Tribe 1–2 |
| F-2 | Runtime and provider capability proof | Owner | Tribe 3 |
| F-3 | Original design system + fixed five tabs | All | Tribe 4 |
| F-4 | Server-side feature flags, release registry, kill switches | Owner | Tribe 5 |
| F-5 | Release pipeline: freeze, candidate, canary, rollback | Owner | Tribe 6 |
| F-6 | Narrow provider seams + AItools link (flag off) | Owner | Tribe 7 |
| F-7 | Accounts, sessions, recovery, compromised-identity containment | Student | Tribe 8–9 |
| F-8 | Schema evolution, API protocol | Engineer | Tribe 10–12 |
| F-9 | Outbox, durable workers, data contracts | Engineer | Tribe 13–15 |
| F-10 | Private object storage with scoped grants | Student | Tribe 16 |
| F-11 | Audience policy, profiles, avatar, block, mute, erase | Student | Tribe 17–18 |
| F-12 | Reports, severity queues, actions, appeals, legal path | Moderator | Tribe 19–20 |
| F-13 | Abuse restrictions, revocation, data download, scoped erasure (+ retention-class hook) | Student | Tribe 21–22 |
| F-14 | College registry, email verification, alternate proof, **membership kinds** (student, teacher, staff, alumni) and lifecycle | Student, operator | Tribe 23–24 |
| F-56 | **Strict 18+ gate at onboarding** (DOB; under-18 refused, no child data kept) | Everyone | Tribe 23 |
| F-15 | ~~Exactly 12 Tribes, college mapping~~ **Retired** → F-53 | — | — |
| F-53 | **Hero Tribes:** 21 Tribes after the Param Vir Chakra recipients; balanced-random permanent identity; chapters; tribute; add-a-Tribe when a new award is made | Student, operator | Tribe 25 |
| F-55 | **Shared contracts v2:** authority (scoped grants and terms), policy scopes (chapter, channel, section, purchase entitlement), trust keys, safety scope, money type | Engineer | Tribe 26 |
| F-16 | Campus Pilot wave exit | Owner | Tribe 27 |
| F-46 | Design System v2 "lucid UI" | All | Tribe 27A |
| F-17 | Create: drafts, explicit audience, **attribution** (person, channel, club, Professional), publish, edit, permalink, delete | Student | Tribe 28–29 |
| F-21 | ~~College/club Pages~~ **Retired** → F-54 (and clubs in F-22) | — | — |
| F-54 | **College Channel:** one per college, auto-created; public face and members' space; section registry; announcements; follow | Student, administration | Tribe 30 |
| F-58 | **College Administration:** 11 elected + 1 Steward; interim founding panel; portfolios; motions; delegation; transparency log; hard limits | Administration, Steward | Tribe 31 |
| F-59 | **Elections:** eligibility snapshot, nominations, SNTV secret ballot, tally, challenge, certification, recall, vacancies, 4-year cap | Verified student | Tribe 32 |
| F-60 | **Channel moderation:** scoped queues, platform-only S0/S1/L, channel-scoped restrictions, appeals to an independent reviewer | Administration, staff | Tribe 33 |
| F-23 | ~~Tribe file submissions~~ **Retired** → F-57 | — | — |
| F-57 | **Academics:** PYQs, notes, question materials (intake, scan, approve, version, withdraw) | Student, administration | Tribe 34 |
| F-22 | Clubs (as sub-channels) and events: capacity RSVP, waitlist, attendance | Club lead, student | Tribe 35–36 |
| F-30 | Confessions: text-only, pseudonymous, **pre-moderated by the administration**; authorship sealed and platform-only | Student, administration | Tribe 37–38 |
| F-38 | **College opportunities:** administration-posted, apply, status (moved from Tribe 65) | Student | Tribe 39 |
| F-18 | Home feed, channel-aware | Student | Tribe 40–41 |
| F-20 | Comments, informational votes, counters | Student | Tribe 42–43 |
| F-19 | Safe caching, tracing, health views | Engineer | Tribe 44 |
| F-24 | Search and directories (skills-aware) | Student | Tribe 45–46 |
| F-25 | Inbox, preferences, content-neutral push | Student | Tribe 47–48 |
| F-26 | Privacy-safe measurement and experiments | Owner | Tribe 49 |
| F-27 | ~~Marketplace of Ideas wave exit~~ **Retired** → F-61 | — | — |
| F-61 | College Self-Rule wave exit | Owner | Tribe 50 |
| F-52 | **First APK** (moved from 62A): the owner's first real-device look | Owner | Tribe 50A |
| F-28 | Follow graph, fans, requests | Student | Tribe 51–52 |
| F-29 | Chat with explicit eligibility, ordered delivery, receipts, reports | Student | Tribe 53–54 |
| F-32 | Photo posts with safe derivatives | Student | Tribe 55–56 |
| F-33 | Short video (D-12) | Student | Tribe 57–58 |
| F-48 | Stories | Student | Tribe 58A |
| F-49 | Reels / shorts | Student | Tribe 58B |
| F-62 | **Showcase and online personality:** skills, projects, achievements, talent board, public link | Student | Tribe 59 |
| F-63 | **Organisations and opportunities II ("biz"):** verified organisations, cross-college listings, apply with a showcase snapshot, anti-scam | Organisation, student | Tribe 60 |
| F-31 | ~~Voices wave exit~~ **Retired** → F-64 | — | — |
| F-36 | ~~Media and Play wave exit~~ **Retired** → F-64 | — | — |
| F-64 | Showcase wave exit | Owner | Tribe 61 |
| F-65 | **Professional accounts:** apply → administration decision (7 days, auto-escalation, conflict of interest) → India-wide activation fee to Tribe → active; revoke, appeal, transfer | Member, administration | Tribe 62 |
| F-66 | **Money core (price pipeline):** price registry, orders, journal ledger, provider seam with a **preview-only TEST provider (MOCKED)**; production flag closed | Owner, engineer | Tribe 63 |
| F-67 | Storefront and digital products (purchase-bound grants) | Professional, buyer | Tribe 64 |
| F-68 | Memberships ("fans"): tiers, exclusive content, members-only chat. Never explicit | Professional, fan | Tribe 65 |
| F-50 | Video courses, long video, channels, playlists | Professional, learner | Tribe 66 |
| F-34 | Live classes (was organizer live events), D-13 | Professional, learner | Tribe 67 |
| F-69 | **1:1 sessions:** booking, chat, audio and video calls, call safety, release on completion | Professional, buyer | Tribe 68 |
| F-70 | **Earnings and payouts:** wallet, holds, KYC, payouts, TDS/TCS records, disputes; **Razorpay** (owner approval) | Professional, owner | Tribe 69 |
| F-51 | Chat III: media, voice notes, sharing, story replies, message requests | Student | Tribe 70 |
| F-71 | Earn wave exit | Owner | Tribe 71 |
| F-72 | **Indian Tribe League:** 21 franchises, franchise-owner accounts, charter, console | Franchise owner | Tribe 72 |
| F-73 | League scouting and rosters (from opt-in showcases) | Franchise owner, student | Tribe 73 |
| F-47 | Rivalry, now **League seasons, competitions, standings, leaderboards**, prizes and sponsorship | Student, franchise owner | Tribe 74 |
| F-74 | League fans and pride pages | Student | Tribe 75 |
| F-75 | League wave exit | Owner | Tribe 76 |
| F-35 | One no-stakes asynchronous campus game | Student | Tribe 77–78 |
| F-37 | Google Drive pick/import, link, disconnect | Student | Tribe 79–80 |
| F-39 | Low-data shell, drafts, accessibility, crash recovery | Student | Tribe 81 |
| F-40 | Personal Tools wave exit + AItools link on | Student | Tribe 82 |
| F-41 | 18+ dating lane (closed flag) | Opted-in adult | Tribe 83–84 |
| F-42 | Adult lane design proof + build freeze | Owner | Tribe 85 |
| F-43 | 30 audit-only phases | Owner | Tribe 86–115 |
| F-44 | Web app (React) mirroring each mobile phase | All | After each mobile phase |
| F-45 | AItools A–Z | Student (via link) | Separate project |

## Phases
- **Tribe 21** (current) → abuse controls and revocation → F-13 · `phase21/requirement.md`, `phase21/journeys.md`
- **TH1, Tribe 22** → test hygiene; privacy rights + retention hook → F-13
- **Tribe 23–27, 27A** → campus foundation, 18+, Hero Tribes, shared contracts v2, Campus Pilot exit, Design System v2 → F-14, F-56, F-53, F-55, F-16, F-46
- **Tribe 28–50, 50A** → content core, College Channel, Administration, Elections, moderation, Academics, events and clubs, confessions, opportunities, feed, comments, cache, search, notifications, experiments, wave exit, First APK → F-17, F-54, F-58–F-61, F-57, F-22, F-30, F-38, F-18, F-20, F-19, F-24–F-26, F-52
- **Tribe 51–61, 58A, 58B** → social graph, chat, photos, short video, stories, reels, showcase, organisations, wave exit → F-28, F-29, F-32, F-33, F-48, F-49, F-62–F-64
- **Tribe 62–71** → Professionals, money core, storefront, memberships, video courses, live classes, 1:1 sessions, earnings and payouts, Chat III, wave exit → F-65–F-71, F-50, F-34, F-51
- **Tribe 72–76** → Indian Tribe League → F-72–F-75, F-47
- **Tribe 77–85** → game, Drive, resilience, tools exit, closed adult lane, freeze → F-35, F-37, F-39–F-42
- **Tribe 86–115** → audits → F-43
- **Web port** → F-44, after each mobile phase. **AItools** → F-45
- **Detail:**
  - order and cards: `plan/tribe/15-roadmap-v2.md`;
  - design: `plan/tribe/14-central-features.md`;
  - older roadmaps (`10-…`, `12-…`) remain the source of card text.

## UI/UX Rules
- **Navigation:**
  - Exactly five bottom buttons in a fixed order. Create is a sheet.
  - Title bar: search, inbox, avatar.
  - The tab set is re-examined at 27A for the College Channel (the owner sees it at 50A).
- **Naming:**
  - A college's home is always a **College Channel**, never a "page".
  - Seats are "College Administration". The company seat is "Tribe Steward".
- **Respect:**
  - Tribe names and tribute follow official sources.
  - No medal image. The award's name appears only in factual tribute text, pending legal review.
- **Original design:** no copying another app. Design review ≥ 16/20 per screen. Design System v2 at 27A.
- **Audience clarity:**
  - Every item shows its source (person, channel, club, Professional) and its audience.
  - The default audience is the safest.
- **Elections:** candidates appear in random order per viewer, with an equal statement for each. No promoted candidates.
- **Money:**
  - Prices in ₹, with taxes shown before payment. Refund, no-show and reschedule rules shown before payment.
  - No dark patterns (E-Commerce Rules 2026 amendment).
- **Honesty:**
  - No fake peers or activity. Seeded content is labelled.
  - Hidden results are never hinted at.
  - **MOCKED** payment states are labelled in preview.
- **Inclusive:** English + Hindi for core actions. Hinglish supported. WCAG 2.2 AA.
- **Light:** low-end Android first. Lazy media, no autoplay audio by default.
- **Private notifications:** content-neutral push.

## Integrations
| Need | Choice (status) |
|---|---|
| Database | D-01: Emergent MongoDB, single-document atomic writes plus an embedded outbox. Ballots, tallies and the journal ledger are all single-document |
| Sign-in | D-02: email one-time code (JWT) + Emergent-managed Google, linked to one account |
| College email verification | Emergent-managed email (Resend) |
| Push | Emergent-managed push |
| File storage | Emergent Object Storage, private by default |
| Payments | **Razorpay, later** (the owner's company account). Until then a **preview-only TEST provider (MOCKED)** behind the T7 seam, with production closed (owner: "Razorpay abhi mat lagana"). Connected only at Tribe 69, with the owner's approval |
| Video | D-12: owner account (**Open**, needed at Tribe 57) |
| Live and 1:1 calls (RTC) | D-13: owner account (**Open**, needed at Tribe 67–68) |
| KYC and payouts | Through Razorpay at Tribe 69 (owner's account) |
| Google Drive | D-14 (**Open**, Tribe 79) |
| Age | Strict 18+ self-declared DOB at onboarding (Tribe 23). Stronger proof at payout KYC. The dating lane keeps D-10 |
| AI moderation help | D-16: off |

## Edge Cases
- **Full list:** `plan/tribe/14-central-features.md` §9. Each phase turns its part into journeys.
- **Verification:** a similarly named college, no campus email, a parent university sharing a domain, a 17-year-old fresher (refused kindly).
- **Membership:** transfer mid-term (Tribe and Professional status stay; seats end), graduation to alumni, expired renewal with read-only grace.
- **Tribes:** concurrent verifications in one college stay balanced; a new Tribe mid-semester; a hero's name used abusively.
- **Elections:** a sign-up surge before nominations, a tie at the last seat, a candidate graduating before certification, 0 candidates, turnout below the floor twice, a recall during an election.
- **Administration:**
  - self-approval refused;
  - pocket veto auto-escalated;
  - an unmasking attempt refused and logged;
  - a bribe request reported;
  - all seats vacant at once.
- **Money:** webhooks early, duplicated or out of order; paid twice; refund after payout; a booking slot raced; IST midnight boundaries.
- **Revocation:** a block arrives while something is in flight (block wins); content withdrawn after caches went out (timed denial).
- **Concurrency:** double-tap and offline retry give exactly one; 50 RSVPs for 10 seats give exactly 10.
- **Failures:** slow networks, low memory, provider outages leave unrelated tabs working.

## Seed Data
- **Synthetic only.**
  - Campuses `CAMPUS_A` and `CAMPUS_B`, plus a similar-name trap.
  - Synthetic students, teachers and alumni; synthetic elections; placeholder prices labelled as placeholders.
  - **No real money.**
- **The 21 Tribes** carry the public historical names of the Param Vir Chakra recipients (official MoD list), with tribute text from official sources.
  - Allowed in preview.
  - Before production: legal review and the owner's sign-off (supersedes D-06's neutral names).
- No real students, IDs, documents, confession text, ballots or chats.
- Real campuses and real content are explicit owner scope, with approval at the audit stage.
