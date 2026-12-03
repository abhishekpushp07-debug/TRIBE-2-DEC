# 01 · Source digest: what the four books require

Page references: **AR** = Architecture and Scale (Vol. 01), **PB** = Implementation Playbook (Vol. 02), **AB** = AItools Blueprint (Book 1), **AP** = AItools A–Z Playbook (Book 2).
Every threshold below is the books' *proposed* value until measured (AR p.6).

---

## Part A · Tribe product rules

### A1. Product bet (AR p.5, 9)
- The bet is useful campus action before a follower graph. The moat to test is verified campus context, recurring useful content, and trusted cross-college communities.
- There are three geographies:
  - **College**: one institution.
  - **Tribe**: one of 12 permanent cross-college communities.
  - **Network**: platform-wide, eligible and published objects only.
- Original visuals only. Never copy another app's design.

### A2. Five bottom buttons (AR p.12, 59–60; DR P01, S31)
- Order is fixed: **Home · Colleges · Tribes · Connections · Create**. Always five buttons, never a sixth, kept in one versioned navigation registry. Large screens use a side rail.
- **Create** is an action, not a destination. It opens an accessible sheet that keeps the current tab's context and returns there when dismissed.
- The title bar holds search, the notification inbox and the avatar. Profile and settings open from the avatar.
- What each tab holds:

| Tab | Holds | Guardrail |
|---|---|---|
| Home | Daily feed, Following/Latest lens, respond, follow source links | Eligibility first, relevance second. Every item shows its source and audience |
| Colleges | Institution overview, joined/official club pages, events calendar, college confessions, trusted documents | A school label is not proof of affiliation or student verification |
| Tribes | Home Tribe identity, cross-campus stories, questions, challenges, file approvals where entitled, Tribe events | Cross-campus content only by explicit current scope. Previews inherit the object's audience |
| Connections | Friend requests, safely scoped chat, optional separate 18+ dating | Dating never appears in social navigation and never affects feed ranking |
| Create | Post, Question, Event, Photo, Confession, eligible special formats | The final submit says exactly who can see it, plus any file-approval requirement |

- **Placement rules:**
  - Pages open inside Colleges or Tribes.
  - The creator dashboard sits behind the organizer account.
  - Photo, Video and Live are composer types, not tabs.
  - Games start from an event, a club or a Tribe challenge.
  - Login, verification and moderation interstitials sit outside the tabs.
- **Audience rules:**
  - The audience in Create starts at the safest scope, resets when the context changes, and asks for confirmation when widened.
  - Global search never reveals that hidden results exist.

### A3. Colleges, membership and verification (AR p.13, 55)
- Institution, campus, academic unit and membership are separate records. Each has an immutable ID, aliases and a source URL. A merge never merges memberships.
- **Proof routes:**
  - Domain email check. A domain is not proof of enrollment.
  - Institution invitation, if approved.
  - Minimal evidence review with redaction guidance, a deletion schedule and human support.
- The decision is stored separately from the private proof. A club officer may confirm club participation but never sees the proof.
- **Membership states:** prospect, pending student, approved student, needing renewal, suspended, former student (alumni).
- Each account has one current verified home college, enforced by a unique rule. Any membership change re-evaluates access and removes stale capabilities.

### A4. Twelve Tribes (AR p.5, 9, 13–14, 55, 60)
- **Exactly 12 global Tribes** with stable IDs Tribe 01–12, seeded once. Names, icons, colours and cadence can be configured. A rename never creates a 13th Tribe.
- Each admitted college maps to one effective Tribe, with effective dates and history. A student gets one current Tribe from their primary home college. A privileged, audited exception field exists.
- Pending accounts see a provisional Tribe with no internal access.
- Interest, club, course/year and pronouns never assign a Tribe.
- **Allocation:**
  - By participation, language, geography and organizer readiness.
  - Never by caste, religion, gender, income or rank.
  - The public rationale and the reviewers are recorded.
- **Bundles** are rotations only. They give no difference in capability or prestige:
  - 01–03: cross-campus questions
  - 04–06: organizer exchange and seasonal competitions
  - 07–09: creative and academic collaboration
  - 10–12: clubs and community support
- **Moving a college to another Tribe:** impact preview, two-person review, effective date, rollback. Old content is never widened.
- A quiet Tribe shows honest availability and real seed events. Never fake peers, fake stats or a crawlable roster.

### A5. Audience lattice (AR p.14, 56, 62)
- From narrowest to widest: **Draft/Private → Personal recipients → Campus only → Tribe only → Verified invited campuses → Public** (Public needs explicit eligibility plus the publisher's assent).
- Audience is separate from ranking. Comments inherit the audience and may be stricter, never broader. A reshare takes the most restrictive audience.
- Audience kinds: Owner, Campus, Tribe, Club, Recipients, Published, Protected case. They use typed scope references, not polymorphic IDs.
- **One policy module** decides every read. A denial returns zero bytes (DR S01).

### A6. Home feed (AR p.15, 39–40, 64)
- **Content types and their rules:**
  - Media cards, threaded Q&A with answer markers, and short dated campus notes.
  - A correction is not a reaction. A poll vote is not an RSVP.
- **Eligibility filters run first:** blocks, membership, object state, audience, file policy.
- **Sources:** college, eligible Tribe, followed accounts and Pages.
- **Ranking:**
  - Bounded ranking with caps on author and type exposure, plus a small exploration slice.
  - Stale, duplicate and repost content is downranked.
- **Display and controls:**
  - Labels such as "From your college".
  - Newest-first option and an explicit Following lens.
  - No required autoplay or loud audio.
- **Rank v1 example:** 0.40·freshness + 0.25·explicit affinity + 0.20·campus usefulness + 0.15·quality. Learned ranking comes only after exposure metrics, audit and holdouts.
- If ranking fails, fall back to a chronological authorized feed.
- Phase 1 feed is fan-out on read. A hybrid materialized feed comes only when measurement says so. The candidate inbox never grants access.

### A7. Campus confessions (AR p.16, 105–106; PB p.12)
- **What a confession is:**
  - A moderated publication queue, not chat. **No anonymous private chat.**
  - A rotating, surface-specific pseudonym. Only the platform knows the author.
- **Pilot rules:**
  - Campus-scoped, text only, pre-moderated before publishing.
  - No URLs, attachments, exact locations, confession-to-person posts, guess-who, polls about identifiable students or outrage trending.
  - 18+ or counsel-approved cohorts, English/Hindi/Hinglish, a daily cap, chronological order.
- **Safety:**
  - If human review coverage fails, publication is held. Reports stay open.
  - The body is never shown in notifications or previews.
- **Identity bridge** (revealing an author): private keys, two-person approval, case ID, supervisor sign-off, expiry. Never visible in metrics.
- **Six required tests** (AR p.106):
  1. An identifying allegation is caught.
  2. College B sees no snippets.
  3. A revoked member cannot fetch CDN media.
  4. A representative cannot export the alias.
  5. The draft is held when screening is down.
  6. A removed account can still see its case status.
- Tribe-wide confessions come later. They need the author's opt-in, fresh moderation, a new audience decision and cross-college safety capacity. Old content is never auto-promoted.

### A8. Connections and women-first dating (AR p.16–17, 57, 67, 103–104)
- **Ordinary connections:**
  - Message requests with explicit acceptance, scoped inboxes, block/report and rate limits.
  - An event host may send logistics messages to RSVPs only.
- **Dating eligibility:**
  - A separate lane, off by default.
  - **Verified adults only**, via minimised age verification. No exact birthdate is stored and Aadhaar is not used by default.
  - Gender is never inferred from a name, photo, college or model.
- **Interest signal (man to woman):**
  - The man sends **one structured interest signal**: no text, media, gift, voice, link or caption.
  - It is subject to a cool-down, an interest cap, and no re-interest after a dismiss.
- **Woman's control:**
  - She sees the signal only if she has opted in.
  - **Only she can send the first message.** It is inserted atomically with the conversation, and no conversation exists until she does.
  - She can ignore, remove, report or block.
- **Rules that close bypasses:**
  - Acceptance alone never lets the man message.
  - The same rule applies to GIF captions, stickers, voice invites, scheduled sends, gifts, push, email, callbacks, bulk writes, support tools and migrations.
  - Age, grant and block are rechecked on every send. Block always wins.
  - Payments never bypass first-message consent.
- **Banned:** precise location, class timetable, minors, ambiguous age, broad search.
- **Pair states:** discoverable, interest pending, mutual ready, woman-opened, conversation active, expired, paused, unmatched, blocked.
- **Metrics:**
  - Track interest → woman-initiated conversation, negative-contact reports and severe-report time.
  - Never optimise interests, swipes or spend.
- **Launch:** a closed pilot only, after mature trust operations and store review. Same-gender and nonbinary flows are a separate future decision, never silently assigned.

### A9. Pages, clubs and events (AR p.17–18)
- **Page types:** platform-maintained institution page, verified institution-affiliated Page, independent group Page with a labelled relationship.
- **Every Page has:** an owner, delegates, recovery, end-of-term revalidation and an ownership transfer trail.
- **Event card:** organizer, title, time, venue, audience, capacity, accessibility, price, participation method, source.
- **Event lifecycle:** draft → published → registration open → capacity reached → materially revised → cancelled → completed.
- **RSVPs:**
  - Private by default.
  - Waitlist promotion expires, so there are no phantom seats. Locking means there is never a double-booked final seat.
- **Check-in:** manual lookup first, then QR, then offline only after reconciliation is proven.

### A10. Files, Drive, photos, video, live, games (AR p.18–20, 77–78, 107–111)
- **Files:**
  - A file starts private.
  - Its states run pending validation → pending review → changes requested → approved for a declared audience → revoked or expired.
  - A re-upload is a new version, and a replacement never inherits approval.
  - Permissions also cover filenames, previews, OCR text and derivatives.
- **Tribe uploads:**
  - States: staged → type/size check → malware/content scan → metadata strip/preview → pending rights and safety → released or held.
  - Content is served from an isolated content domain. No HTML/SVG/Office runs on the app origin.
  - Unknown or password-protected archives are rejected.
- **Google Drive:**
  - Opt-in convenience only. Never storage or a CDN.
  - Uses the **`drive.file` scope only**, with Google Picker and a separate OAuth project from campus login.
  - Three actions: link (nothing is fetched), import copy, disconnect. Disconnect revokes access and stops jobs.
  - Checks `canDownload`. Pilot covers PDFs and raster images. Google data never goes to analytics, ads or training.
- **Release order:** text → photos → short video → resource files → staffed live → no-stakes games. Each step can fail on its own (M0–M5, G1–G3, AR p.77–78).
- **Photos:** strip location metadata, generate derivatives, require alt text.
- **Video:** captions, H.264/AAC ABR, no default autoplay audio. Never shown as "posted" until variants are ready.
- **Live:**
  - Organizer-controlled, for a verified audience.
  - A staffed moderator and an emergency stop with a recorded reason.
  - Replay only with consent.
- **Games:** one non-monetary asynchronous trivia/match-up attached to an occasion. The server decides time and score. No money, chance or bets.

### A11. Activation, inclusivity, measurement (AR p.9–10, 20–23)
- **Campus rollout:**
  - Campus by campus, through trusted organizers.
  - A 2–3 week pre-launch sprint: map 8–12 initiatives, 4–6 recurring clubs, moderators and welcome questions.
  - Seeded content is labelled honestly. Never fake activity, and never activate all 12 Tribes with empty panels.
- **First test campuses (profiles):**
  - A large urban college where clubs publish.
  - A Bihar-type regional campus.
  - A smaller institution with inconsistent email.
- **Inclusivity:**
  - Bilingual framing of core actions (English/Hindi). Hindi, transliteration, Kannada/Tamil and other scripts are supported in user text, with transliteration-tolerant search.
  - Low-end Android first: pagination, lazy media, reduced motion, local drafts, idempotent retries.
  - No private subject on the lock screen.
- **Primary outcome:** **Weekly Verified Students with a Meaningful Campus Action**, per campus.
  - Qualifying actions: attended an event, posted an approved club update, gave a useful answer, joined a club or cross-campus activity.
  - Not counted: impressions, anonymous likes, dating conversations.
- **Analytics privacy:**
  - Small cells are suppressed.
  - No confession text, dating signals or file names go into analytics.
- **Experiments:** pre-register the hypothesis, endpoint, guardrails, unit and minimum effect. Stop early only on guardrails.
- **Monetization** comes only after trust: organizer tools, event operations, labelled sponsorships outside sensitive surfaces. Never targeting on verification, dating or confessions.

### A12. Roadmap gates, holds and usability bars (AR p.23–25, 28; PB p.20)
- **Release waves:**

| Wave | Scope | Entry | Exit |
|---|---|---|---|
| Campus Pilot | Account, selected colleges, 12-Tribe directory, gated Create shell | A–H pockets + owner-approved cohort | Stable IDs, synthetic membership matrix, accessibility, reversible flags |
| Marketplace of Ideas | Create, mixed feed, threads, pages, approved files | I–L + operational F | Policy-first content, original design, accessible publishers, reliable withdrawal |
| Voices and Connections | Moderated confessions, ordinary requests, DMs | M/N + escalation | Campus boundary, privacy, block and response tests, stable links |
| Media and Play | Photo, video, games, authorized live | P–S workers, access, budgets, moderation | Asset lifecycle, stage/broadcast, tested emergency stop, limits |
| Personal Tools | Personal Drive action, AItools mention | T/V scope and privacy | Real opt-in/revoke, clean disabled state |
| Adult Lane Pilot | 18+ discovery, interest, woman's first message | O + safety, age readiness, staffed escalation | Full server policy across APIs/realtime, denial stress tests |

- **Usability bars:**
  - **80%** complete membership, event and useful-question tasks without help.
  - **≥90%** predict the audience correctly.
  - **100%** enforcement. Any false accept in a privacy fixture blocks widening.
- **Holds:**
  - No new campus without a named verification and moderator owner.
  - Hold if the urgent backlog is past target, if students cannot predict scope, or if author permissions fail.
  - Dating stays held until age eligibility, controls and trust review are in place.
- **Acceptance journeys, in order of student value** (AR p.24–25), with the Tribe phase that proves each:

| # | Journey | Proved at |
|---|---|---|
| 1 | New fresher with an alternate address (trap: a similarly named college) | Tribe 27 |
| 2 | Trip after a moved event | Tribe 46 |
| 3 | Inter-college collaboration | Tribe 46 |
| 4 | Noisy first-class question (Hinglish/Hindi) | Tribe 46 |
| 5 | Private club information (pending file approval) | Tribe 46 |
| 6 | Dated club succession | Tribe 46 |
| 7 | Dating eligibility and consent | Tribe 70 (closed flag), audited Tribe 83 |
| 8 | Reporter follow-up on a campus confession | Tribe 53 |
| 9 | Slow-network copy and recovery | Tribe 66 (re-checked at the Tribe 67 wave exit) |
| 10 | Cancelled Live with no replay | Tribe 62 |

### A13. Competitor lessons (AR p.10–11)
- **Fizz**: verified membership plus moderated peer context.
- **Sidechat/Yik Yak**: structured confession categories with internal accountability.
- **Instagram Notes**: one-tap, low-friction post types.
- **Reddit**: searchable threaded answers. Votes never override eligibility.
- **X Lists**: explicit Following/Latest lens.
- **Discord Student Hubs**: club directory plus an announcement channel.
- **ZeeMee**: accepted-student onboarding (under-18s kept out of dating).
- **Campus event tools, Meetup, Eventbrite**: capacity, waitlists, QR check-in.
- **Bumble BFF**: mutual consent and ending unwanted chats.
- **WhatsApp**: legitimate share links and reminders.
- **Unstop**: teams and deadlines.
- **Offcampuz**: direct Indian competitor to compare against.
- Benchmark against WhatsApp and the college's current process.

---

## Part B · Tribe architecture rules (AR p.29–76)

### B1. Platform spine
- **Keep the existing stack if it already works.** Adopting any new provider is its own migration, with a rehearsal and a rollback (AR p.29).
- **Reference stack:**

| Layer | Choice |
|---|---|
| Clients | Expo/React Native + accessible web |
| API | Modular monolith, stateless, survives zone loss |
| Database | Managed PostgreSQL with point-in-time backup and a tested restore |
| Async work | Durable jobs plus a transactional outbox (Kafka or queues only as measured upgrades) |
| Media | Object storage with quarantine, isolated transcoding and a CDN |
| Cache | Disposable only |
| Realtime | A separate gateway, only after chat qualifies |
| Search | PostgreSQL bounded lexical search first |

- **The first stage avoids** service mesh, global distributed databases, large streaming clusters and custom orchestrators.
- **Modules:** Identity, Graph, Membership, Content, Discovery, Conversation, Notification, Library, Policy, Audit. A module never writes another module's records (AR p.58–59).
- **Bring-up order** (AR p.54): read-only audit + restore proof → actor/membership → post + feed → outbox/worker → media intent → realtime → protected domains → scale cutover.

### B2. API contracts (AR p.33–34, 72)
- **IDs and versions:**
  - IDs are opaque. A slug is only a lookup, never authorization.
  - Breaking changes get `/v1`-style paths. Fields are added, never removed. Clients have an unknown-enum fallback.
  - Clients N and N-1 are supported.
- **Writes:**
  - The idempotency key is (account, operation, client key 12–160 characters) plus a body hash.
  - Same request → same result. Different body → typed conflict.
- **Errors:** RFC 9457 Problem Details with code, status, trace_id, retryable and display_key. 429 includes Retry-After.
- **Cursors:** keyset, scoped to the actor and the filters. Authorization reruns on every page.
- **Web sessions:** HTTP-only cookies plus CSRF protection. **Mobile:** secure token storage.

### B3. Data invariants (AR p.34–37, 55–58)
- **Concurrency rules:**
  - Membership has a generation number.
  - Directed edges are unique. RSVPs are unique, with capacity checked under a lock.
  - A message is identified by room + seq + sender message ID.
  - Deletion always beats delayed projections.
- **Safe migrations:** expand → dual read → bounded resumable backfill → validate → switch reads → canary → remove old. Never delete a migration to roll back.
- **Row-level security** is defence-in-depth only. The app still enforces campus, block and group rules.
- **Replicas** are never a privacy authority. Read-after-write goes to the writer.

### B4. Events, feed, chat, media, search, notifications (AR p.37–44, 64–70)
- **Outbox:**
  - The event commits with the write and carries IDs only.
  - Workers claim with leases and fencing tokens. Tombstones are written for hide/delete.
  - Exactly-once delivery to outside systems is treated as unsafe, so consumers dedupe instead.
- **Chat:**
  - Acknowledge only after commit. Catch up with `?after_seq`.
  - WebSocket and push are hints only. Sockets run in the foreground only. Typing and presence are dropped first under load.
  - There is no end-to-end encryption promise.
- **Media:**
  - Flow: upload intent → quarantine → complete with checksum → sandbox transcode → safe variants.
  - States: reserved, uploaded, processing, ready, rejected, revoked.
  - Private media uses signed URLs, or a scoped proxy when instant revocation is needed.
- **Search:**
  - Never index DMs, dating, confession authorship or verification papers.
  - Counts and snippets come from authorized results only.
  - If the index is down, run a bounded eligible query, never a full scan.
- **Notifications:**
  - The in-app inbox is the source of truth. Push and email are best effort.
  - Push content is neutral. Deep links re-authorize.

### B5. SLOs, scale and recovery (AR p.44–51, 71–75, 117–122)
- **Proposed SLOs:**
  - 99.9% monthly availability.
  - Metadata p95 ≤ 300 ms.
  - First feed page p95 ≤ 450 ms.
  - Search p95 ≤ 400 ms.
  - Chat commit p95 ≤ 250 ms.
  - First content on Android 4G p75 ≤ 2.5 s.
- **Ladder:**
  - Campus proof: 1–3 campuses, ≤ 5k DAU.
  - Regional: 50–100k DAU.
  - National: 1M DAU.
  - 10M DAU objective.
  - A separate 10M-socket sensitivity study.
- **10M DAU model:** 525,000 peak sessions, 288,750 sockets, 25,434 API req/s. This is a model, not a promise.
- **Disaster recovery targets:**
  - Zone loss: RTO ≤ 10 min with no loss of acknowledged writes.
  - Region disaster: RTO ≤ 8 h, RPO ≤ 1 h.
  - Never claim a second region before it has been exercised.
- **Kill switches:** personalization, push, dating entry, Drive jobs, media variants. Each one is practised in staging.

### B6. Fallbacks when the platform can't do something (AR p.29–75)
- Can't check membership, blocks or moderation → **fail closed**.
- Search down → bounded eligible query.
- Ranking fails → chronological feed.
- Transcode incident → text only.
- Push fails → the inbox still works.
- Cache lost → no hidden-content reveal.
- Can't revoke instantly through the CDN → scoped streaming proxy.
- Unsure after a restore → default to closed.
- Managed WebSocket is acceptable for a first version.

---

## Part C · Safety, compliance, stores (AR p.97–115)

- **Four separate assertions:** account, age eligibility, membership, community role. A college badge does not prove age.
- **Check order:** emergency/legal hold → account status → market flag → age → membership/role → block → resource audience → per-action consent → quota.
- **What launch never allows:** unauthenticated indexing of user content, cross-college name indexing, public rosters.
- **Capability matrix:**
  - Unknown age → no scoped content.
  - Verified minor → no dating.
  - Adult with dating off → no dating access.
- **India:**
  - DPDP Act 2023 + Rules 2025 (G.S.R. 843(E), 13 Nov 2025): core duties apply at 18 months (≈ May 2027). Child = under 18, which needs verifiable parental consent and bans tracking and targeted ads.
  - IT Rules (amended 10 Feb 2026), grievance clocks:
    - Acknowledge in 24 h, resolve in 7 days.
    - **2 h** for nudity, sexual content and impersonation.
    - **3 h** on a court order.
  - Removed information and registration data are kept 180 days. The SSMI threshold is 50 lakh Indian users.
  - POCSO §19/§21 needs a designated lead.
- **Other markets:** EU GDPR/DSA, UK OSA, US COPPA and Australia each have their own conditions. Region is never taken from device locale. When rules conflict, apply the stricter safeguard.
- **Apple and Google:**
  - Filtering, reporting, blocking, published contact, in-app and web account deletion.
  - Avoid anonymous or random chat.
  - Google Play "Restrict Minor Access" for dating.
- **Age states:** UNKNOWN, MINOR_CONFIRMED, AGE_DECLARED, ADULT_VERIFIED, NEEDS_REVIEW, EXPIRED, REVOKED. If the age service is down, dating is denied and everything else keeps working.
- **Pre-launch store test list** (AR p.102):
  - A minor logging in on an old build.
  - A reviewer demo account that is an eligible adult.
  - DOB boundaries per region.
  - A read-only staff role.
  - Report and block.
  - Deletion on mobile and web.
  - Abusive usernames in push.
  - An offline cached dating link.
- **Block:**
  - Works in both directions and bumps the policy epoch.
  - Invalidates caches and cancels pending requests.
  - Evidence is queued before reachability is removed. Reports stay possible after a block.
- **Moderation operations:**
  - Urgent cases get paging + containment. Pilot targets: page ≤ 5 min, first response ≤ 15 min, containment ≤ 60 min.
  - Routine cases: acknowledge ≤ 1 h, median review < 24 h. These are never published as guarantees.
  - If no reviewer is available, high-risk features are held.
  - Staffing formula: inbound × minutes ÷ 60.
- **Inherited-app regression suite** (AR p.113–115):
  - Login, feed, search, notifications, DMs, offline, background work, deletion.
  - Isolation checks: Drive off, Tribe publishing paused, confessions paused, dating outage.
  - Drills: a minor on an old client, interest queued before a block, provider outage, signed media removal, queue overflow, Drive scope change.

---

## Part D · AItools (AB, AP)

- **Shape:**
  - A focused file workbench for six families: PDF, Image, ZIP, RAR, CAD, OCR.
  - **96 tool contracts**, released in Pilot → Core → Expansion → Gated order.
  - Six pilots: pdf-merge, image-resize, zip-extract, rar-extract, cad-dxf-preview, ocr-searchable-pdf.
- **How it processes files:**
  - On the device first. Server processing only by explicit user choice.
  - Outside processors are off by default.
  - Nothing from file content, OCR text, passwords or signed URLs goes into telemetry (AB p.3–4).
- **Stack (AB p.15–16):**
  - React/Vite/TS UI, FastAPI control API, PostgreSQL job metadata, private S3-style storage, PostgreSQL leases for queues.
  - Separately packaged, network-disabled, per-job sandboxed native workers.
- **Emergent boundary (AB p.4–5, 16):**
  - Emergent preview is for design, local tools and demo fixtures.
  - Native binaries, migrations, isolation and failure drills need an **owner-controlled staging** environment.
  - Public release needs owner-controlled production with a backup/restore drill.
- **Retention:**
  - An abandoned upload is revoked after 30 min.
  - Output is usable for 1 h. The workspace expires after 4 h.
  - Cleanup p99 ≤ 15 min. "Delete now" works immediately.
- **The "world-best" claim:** one pre-registered differentiator that beats the strongest accessible comparator on a frozen corpus. A fast but wrong output fails. Otherwise Gate 4 stays pending (AP p.5–6; AB p.46–47).
- **Owner decisions:** budget and peak capacity, data residency, proprietary codec rights (RAR creation, DWG), production release, a DPDP privacy review before serving India (AB p.47–48).

---

## Part E · Decision records (AR p.611–670)

There are 200 short decision records in five groups: Product P01–P40, Platform PL01–PL40, Social S01–S40, Media M01–M40, Safety SF01–SF40. Each one is cited by ID inside the pocket and audit phases that enforce it. Read the original record whenever a pocket cites it, because these one-line summaries are paraphrased. Most important:
- **P01:** fixed five-button nav.
- **P05:** 12 immutable Tribe IDs.
- **P07:** authorize before rank.
- **P16:** confessions confined to campus, anonymous to peers only.
- **P22:** women initiate.
- **P24:** narrow Drive scope.
- **PL13:** outbox commits with the write.
- **PL16:** tombstones dominate.
- **PL40:** small-pocket release with rollback rehearsal.
- **S01:** one audience policy module.
- **S10:** block both ways.
- **S22:** transactional first message.
- **S31:** no sixth nav entry.
- **S35:** Redis never grants permission.
- **M32:** no-stakes games.
- **SF03:** age is independent of campus.
- **SF07:** first message is promoted in the same transaction.
- **SF13:** pseudonymous only.
- **SF29:** `drive.file` only.
- **SF40:** emergency flags keep reporting alive.
