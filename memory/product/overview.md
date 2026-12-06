# Requirements: Tribe (with linked AItools)

> **Status (2026-12-06):** Tribe 1–20 completed (latest preview release T20-C1). Tribe 21 in progress. Resume point: `HANDOFF.md`.
> **Sources:** four owner-supplied books (see `plan/README.md` §4). The books mark their own names, numbers and interpretations as *proposed* until the founder approves them. Owner choices are tracked in `plan/02-decision-register.md`.
> **Full plan:** `plan/README.md`.

## Core Value
Tribe is a verified college social network. It helps students do **useful things on their own campus** first: ask and answer, find events, join clubs, share approved files. It then connects campuses through **12 permanent cross-college Tribes**. Every item shows who can see it. Safety, privacy and honest content come before growth.

Built **mobile first (Expo)**, then the web (React) on the same backend. **AItools**, a separate file-tools workbench, is reached through a simple link in Tribe.

## Personas & Roles
| Persona / role | What they need |
|---|---|
| Guest / prospect | A limited outside view of a college, plus onboarding help. No member content |
| Pending student | Verification progress and safe features only. Provisional Tribe, no internal access |
| Verified student | Home, Colleges, Tribes, Connections, Create inside their verified scopes |
| Fresher without campus email | An alternate proof route with human review |
| Club organizer / Page owner | Pages, events, RSVPs, attendance, delegated roles, succession |
| Tribe steward | Reviews and approves Tribe files (one exact revision at a time) |
| Campus moderator / Trust & Safety staff | Report queues with clocks, actions, appeals, a sealed identity bridge for confessions |
| Campus operator / admin | College registry, verification review, Tribe mapping (two-person review) |
| Opted-in verified adult (dating lane) | Closed, separate lane. A man sends one interest signal. A woman sends the first message |
| Founder / owner | Decisions, approvals, budgets, release scope, handoff |
| Support/review engineer | Reproduce, audit and hand over from the evidence alone |

## Features
| ID | Feature | Persona | Phase |
|---|---|---|---|
| F-1 | Baseline, evidence harness, synthetic fixtures, decision ledger | Owner | Tribe 1–2 |
| F-2 | Runtime and provider capability proof on Emergent | Owner | Tribe 3 |
| F-3 | Original design system + fixed five tabs: Home · Colleges · Tribes · Connections · Create | All | Tribe 4 |
| F-4 | Server-side feature flags, release registry, kill switches | Owner | Tribe 5 |
| F-5 | Release pipeline: freeze, candidate, canary, rollback | Owner | Tribe 6 |
| F-6 | Narrow provider seams (webhooks, credential rotation, vendor exit) + AItools link built flag-off | Owner | Tribe 7 |
| F-7 | Accounts, sessions, recovery, compromised-identity containment | Student | Tribe 8–9 |
| F-8 | Safe schema evolution, API protocol (idempotency, cursors, budgets, client versions, OpenAPI) | Engineer | Tribe 10–12 |
| F-9 | Transactional outbox, durable workers, data contracts | Engineer | Tribe 13–15 |
| F-10 | Private object storage with scoped grants and lifecycle | Student | Tribe 16 |
| F-11 | One audience policy, profile audience, avatar, two-way block, mute, account erase | Student | Tribe 17–18 |
| F-12 | Reports, severity queues with legal clocks, moderation actions, appeals, emergency/legal path | Moderator | Tribe 19–20 |
| F-13 | Abuse restrictions, privacy revocation, data download, scoped erasure, privacy history | Student | Tribe 21–22 |
| F-14 | College registry, college email verification, alternate proof review, membership lifecycle | Student, operator | Tribe 23–24 |
| F-15 | Exactly 12 global Tribes, college mapping, member Tribe, exceptions, safe rosters | Student, operator | Tribe 25–26 |
| F-16 | Campus Pilot wave exit (acceptance journey 1) | Owner | Tribe 27 |
| F-17 | Create: drafts, explicit audience, publish, edit, permalink, delete | Student | Tribe 28–29 |
| F-18 | Policy-first Home feed, cursors, Following/Latest, explainable ranking | Student | Tribe 30–31 |
| F-19 | Safe caching, tracing, health views | Engineer | Tribe 32 |
| F-20 | Threaded comments, informational votes, reconciled counters | Student | Tribe 33–34 |
| F-21 | College/club Pages with roles and transfer | Organizer | Tribe 35–36 |
| F-22 | Clubs and events: capacity RSVP, waitlist, attendance | Organizer, student | Tribe 37–38 |
| F-23 | Tribe file submissions: scan, steward approval, publish, withdraw | Steward, student | Tribe 39–40 |
| F-24 | Authorized search and directories (Hindi/English/Hinglish) | Student | Tribe 41–42 |
| F-25 | In-app inbox, preferences, content-neutral push | Student | Tribe 43–44 |
| F-26 | Privacy-safe measurement and experiments | Owner | Tribe 45 |
| F-27 | Marketplace of Ideas wave exit (journeys 2–6) | Owner | Tribe 46 |
| F-28 | Follow graph and requests | Student | Tribe 47–48 |
| F-29 | Chat with explicit eligibility, ordered delivery, receipts, reports | Student | Tribe 49–50 |
| F-30 | Campus confessions: text-only, pre-moderated, pseudonymous, sealed authorship | Student, moderator | Tribe 51–52 |
| F-31 | Voices and Connections wave exit (journey 8) | Owner | Tribe 53 |
| F-32 | Photo posts with safe derivatives and metadata stripping | Student | Tribe 54–55 |
| F-33 | Short video with captions and low-data playback | Student | Tribe 56–57 |
| F-34 | Organizer live events with emergency stop and consented replay | Organizer | Tribe 58–59 |
| F-35 | One no-stakes asynchronous campus game | Student | Tribe 60–61 |
| F-36 | Media and Play wave exit (journey 10) | Owner | Tribe 62 |
| F-37 | Google Drive file pick/import (`drive.file` only), link, disconnect | Student | Tribe 63–64 |
| F-38 | Campus opportunities listings | Student | Tribe 65 |
| F-39 | Low-data shell, draft keeping, accessibility settings, crash recovery | Student | Tribe 66 |
| F-40 | Personal Tools wave exit + AItools editorial link switched on | Student | Tribe 67 |
| F-41 | 18+ dating lane (closed flag): man's text-free interest, woman's first message | Opted-in adult | Tribe 68–69 |
| F-42 | Adult Lane design proof + build freeze | Owner | Tribe 70 |
| F-43 | 30 audit-only phases: regression, domain, security, a11y, data, migration, recovery, capacity, cells, cost, compliance, stores, ops, release, launch, handoff | Owner | Tribe 71–100 |
| F-44 | Web app (React) mirroring the mobile app on the same backend | Student | After the mobile phases it mirrors are Completed (separate port phases, planned before kickoff) |
| F-45 | AItools: 26 project phases A–Z, 96 tools × 5 gates each | Student (via link) | AItools A–Z (separate project) |
| F-46 | Design System v2 "lucid UI": the owner's inspiration, motion, Indic typography; every screen re-skinned; a UI gate on every new screen | All | Tribe 27A (D-96) |
| F-47 | Inter-college rivalry: campus-vs-campus and Tribe challenges, season leaderboards, pride pages | Student, organizer | Tribe 38A (D-96) |
| F-48 | Stories (24 h) with policy audiences, close friends, viewers, highlights | Student | Tribe 57A (D-96) |
| F-49 | Reels: a vertical short-video feed and creation | Student | Tribe 57B (D-96) |
| F-50 | Long-form video, channels and playlists (YouTube class) | Student, organizer | Tribe 57C (D-96) |
| F-51 | Chat III: media, voice notes, sharing, story replies, message requests | Student | Tribe 57D (D-96) |
| F-52 | First APK (M-APK1): the owner's first look on a real low-end Android | Owner | Tribe 62A (D-96) |

## Phases
- **Tribe 1** → Baseline and inventory (read-only) → F-1 · `phase1/requirement.md`, `phase1/journeys.md`
- **Tribe 2–7** → Harness, runtime proof, design system and shell, flags, release pipeline, integration seams → F-1…F-6
- **Tribe 8–16** → Identity and data discipline → F-7…F-10
- **Tribe 17–22** → Privacy and safety base → F-11…F-13
- **Tribe 23–27** → Colleges and Tribes, Campus Pilot exit → F-14…F-16
- **Tribe 27A** → Design System v2 "lucid UI" → F-46 (D-96)
- **Tribe 28–46** → Campus content, Marketplace of Ideas exit → F-17…F-27. **38A** inter-college rivalry → F-47
- **Tribe 47–53** → Voices and connections, wave exit → F-28…F-31
- **Tribe 54–62** → Media and play, wave exit → F-32…F-36. **57A–57D** Stories, Reels, long video, Chat III → F-48…F-51. **62A** First APK → F-52
- **Tribe 63–67** → Personal tools, wave exit → F-37…F-40
- **Tribe 68–70** → Adult lane (closed), design proof, build freeze → F-41, F-42
- **Tribe 71–100** → Audits and checks only → F-43
- **Web port** → F-44 (phase docs written before kickoff)
- **AItools A–Z** → F-45 (separate project, own phase docs)

Per-phase detail: `plan/tribe/10-roadmap-build-001-070.md`, `plan/tribe/11-roadmap-audit-071-100.md`, `plan/tribe/12-roadmap-additions-instagram-class.md` (lettered inserts, D-96), `plan/aitools/20-roadmap-a-z.md`.

## UI/UX Rules
- **Navigation:**
  - Exactly five bottom buttons in fixed order. Create is a sheet that keeps the tab context.
  - Title bar holds search, inbox and avatar. A rail on large screens.
- **Original design:** no copying another app. Follow `skills/tribe-design`. Design review ≥ 16/20 per screen.
- **Audience clarity:**
  - Every item shows its source and audience.
  - Create shows exactly who can see a post before submit.
  - The default audience is the safest scope.
- **Honesty:**
  - Empty states never show fake peers or fake activity.
  - Seeded content is labelled.
  - Hidden results are never hinted at.
- **Inclusive:**
  - English + Hindi labels for core actions (D-21).
  - Hindi, Hinglish and other-script text supported.
  - WCAG 2.2 AA. Large text, screen reader, reduced motion.
- **Light:**
  - Low-end Android first: small shell, lazy media, no default autoplay audio.
  - Drafts are kept locally. Retries are idempotent with a visible pending state.
- **Private notifications:** content-neutral push. No private subject on the lock screen.

## Integrations
| Need | Choice (status) |
|---|---|
| Database | D-01 **Decided (provisional):** Emergent MongoDB with single-document atomic writes and an embedded outbox. Re-checked at Tribe 3, 89 and 92 |
| Sign-in | D-02 **Decided:** own email one-time-code accounts (JWT) + Emergent-managed Google sign-in, both linked to one account |
| College email verification | Emergent-managed email (Resend) (Recommended) |
| Push | Emergent-managed push (Recommended) |
| File storage | Emergent Object Storage, private by default (Required by platform rules) |
| Video | D-12: owner account (Cloudflare Stream / Mux / other) (**Open**, needed at Tribe 56) |
| Live | D-13: owner account (LiveKit Cloud / other) (**Open**, needed at Tribe 58) |
| Google Drive | D-14: owner's Google Cloud project, Picker, `drive.file` (**Open**, needed at Tribe 63) |
| Age assurance (dating) | D-10 (**Open**, synthetic only until decided) |
| AI moderation help | D-16: optional (**Open**) |

## Edge Cases
- **Verification:**
  - A similarly named college.
  - A student without campus email.
  - A parent university sharing a domain with its colleges.
- **Membership:**
  - Transfer mid-term.
  - Alumni.
  - Expired renewal with read-only grace.
- **Tribes:**
  - A college moved between Tribes (old content keeps its original scope).
  - A 13th Tribe attempt.
- **Revocation:**
  - Block arrives while an interest, message or notification is in flight. Block wins.
  - Content withdrawn after a link, preview or cache already went out. Timed denial.
- **Concurrency:**
  - A double-tap or offline retry. Exactly one post or message.
  - 50 RSVPs for 10 seats. Exactly 10.
- **Confessions:**
  - Screening is down, so drafts are held.
  - Identifying allegations are rejected.
  - A removed author still sees case status.
- **Dating:**
  - A man tries the general DM route, an old client or a sticker caption before the woman's first message. Denied.
- **Older apps:** an old client opens a disabled or protected deep link. Refused with no side effect.
- **Failures and networks:**
  - Slow or unstable networks.
  - Low-memory devices.
  - Provider outages (push, email, video, live, Drive) leave unrelated tabs working.

## Seed Data
- **Synthetic only**, generated in Tribe 2:
  - Campuses `CAMPUS_A`, `CAMPUS_B` and a similar-name trap campus.
  - Tribe 01–12 with neutral names (D-06).
  - The 13 actor roles (PB p.18).
  - Content-neutral markers such as `CAMPUS_B_PRIVATE_001`.
- No real students, IDs, documents, confession text or chats.
- Real campuses, real seed events and any demo content are **explicit owner scope**. They come only with an approval at Tribe 99.
