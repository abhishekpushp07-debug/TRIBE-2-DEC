# Tribe 1–70 · Build roadmap

The 70 build phases. **Tribe 71–100 are audits only** (`11-roadmap-audit-071-100.md`).

How to read each entry:
- **Pockets** link to full cards in `pockets/tribe-NNN.md`.
- **Owns** is the isolation boundary: the only module, records and flag the phase may create or change.
- **Needs** lists owner decisions from `../02-decision-register.md`.
- **Exit** is the evidence required before the phase counts as Completed.

Every phase also follows `../04-pocket-method.md`:
- 5 steps per pocket
- flags off
- one commit per pocket
- all earlier saved checks re-run

---

## Stage 0 · Ground truth and foundations (Tribe 1–7)

### Tribe 1 — Baseline and inventory · source A · EP-PROMPTS-01
- **Goal:** Get a true picture before building anything. Freeze the current working surface, record "greenfield: prior app contracts absent" with evidence, and map the book's concepts onto the real repository.
- **Work:**
  - Read-only inventory: commits, branches, routes, build and test commands, environment labels, database access, secrets *names* only.
  - Route/role matrix and baseline screenshots.
  - One synthetic flow if one exists.
  - List of unknowns. Pick the first three non-destructive pockets.
- **Owns:** `docs/evidence/tribe/phase-001/` only. **No application code changes.**
- **Exit:** baseline ledger, route/permission map, unknowns list, owner decision register linked, exact commit, commands with exit codes (PB p.7, 9).

### Tribe 2 — Evidence harness, synthetic fixtures and decision ledger · source A (harness A/C/Z, PB p.21–22)
- **Goal:** A test harness that proves things honestly, built before any feature exists.
- **Work:**
  - Read-only and synthetic-write profiles.
  - A fixture generator: two campuses (`CAMPUS_A`, `CAMPUS_B`, plus a similar-name trap), 12 Tribe IDs, the 13-role actor matrix, and content-neutral markers.
  - Run IDs, UTC times and a machine-readable output.
  - **A control test with one wrong assertion that must fail**, then removed.
  - Repository decision ledger in `docs/decisions/`.
- **Owns:** `backend/modules/platform_evidence/`, `backend/tests/harness/`, `docs/evidence/`.
- **Exit:**
  - The harness runs from a clean checkout.
  - The control failure is detected.
  - Fixtures are reproducible by seed. Redaction is verified, so no tokens, URLs or personal data appear in output.

### Tribe 3 — Runtime and provider capability proof · source C · EP-PROMPTS-03
- **Goal:** Find out what Emergent really supports, with harmless probes, before designing around it.
- **Probes:**
  - Database transactions and rollback.
  - Unique and partial indexes.
  - A separate background worker process in preview **and** in deploy.
  - Scheduled jobs.
  - WebSocket through ingress.
  - Emergent Object Storage private grants, expiry and deletion.
  - Email send (managed). Push (managed).
  - Secrets flow. OAuth callback URLs.
  - GitHub export from a reproducible commit.
  - Region and residency facts.
- **Owns:** `backend/modules/platform_probe/` (removable). Capability matrix and ADRs in `docs/decisions/`.
- **Needs:** D-01 (decided from the probe result), D-17, D-22.
- **Exit:**
  - Executed capability matrix, with each item marked Observed, Blocked or Unknown.
  - Fallback chosen for each Blocked item (`../03-emergent-fit.md` §2).
  - Account ownership documented.
  - Clean build proven (PB p.9).

### Tribe 4 — Original design system and five-tab shell · source B · CS-145 · EP-PROMPTS-02
- **Goal:** The app's own look and the fixed navigation, *before* features arrive.
- **Work:**
  - Original visual identity, tokens and type scale (skill: `skills/tribe-design`).
  - **Home · Colleges · Tribes · Connections · Create**, in exactly that order.
  - Title bar with search, inbox and avatar.
  - The Create sheet keeps tab context and returns on dismiss.
  - Safe areas, empty and offline states, large text, screen reader labels, focus order.
  - Deep links and back-stack.
  - Hindi labels for core actions if D-21 is approved.
- **Pockets:** CS-145 Render five bottom navigation targets → `pockets/tribe-004.md`.
- **Owns:** `mobile/src/design/`, `mobile/src/shell/`, `mobile/app/(tabs)/` routes. **Shared contract.**
- **Needs:** D-20, D-21.
- **Exit:**
  - Keyboard and touch tests.
  - Cold-start and nested deep-link tests, with no phantom tabs on small screens or large text.
  - Snapshots and a design review score of ≥ 16/20.

### Tribe 5 — Release registry and server-side feature flags · source B
- **Goal:** Every future feature can be switched on or off safely, per campus, cohort and app version, at the **server**.
- **Work:**
  - A living feature registry recording audience, phone/desktop behaviour and launch prerequisites.
  - Flags evaluated by environment, campus, app version and account, with audit.
  - A deny-priority emergency state. Temporary overrides expire.
  - Disabled routes are gated in both the API and the UI.
  - The registry spells out the difference between a post, a public page, a confession and protected dating.
- **Owns:** `backend/modules/platform_flags/`, `mobile/src/shell/flags`. **Shared contract.**
- **Exit:**
  - Disabled-flag, unknown-flag and old-client tests.
  - A direct API call to a disabled feature is refused with no side effect (PB p.26–27).

### Tribe 6 — Release engineering pipeline · source X · CS-199–204
- **Goal:** A repeatable way to freeze, package, canary and roll back *every* later pocket.
- **Pockets:**
  - CS-199 Freeze a small change pocket
  - CS-200 Build an immutable candidate package
  - CS-201 Pass old-new version integration
  - CS-202 Open a controlled canary
  - CS-203 Disable one pocket and roll back
  - CS-204 Close rollout with serving evidence
  - Cards: `pockets/tribe-006.md`
- **Owns:** `backend/modules/platform_release/`, release manifest format, `docs/evidence/release/`.
- **Needs:** D-17.
- **Exit:**
  - Candidate manifest (commit, config hash, schema revision, flags).
  - Rollback rehearsed by flag on a dummy pocket.
  - Serving revision visible from outside the container.

### Tribe 7 — Integration seams and provider registry · source C · CS-229–234
- **Goal:** Every outside service enters through one narrow, swappable door.
- **Pockets:**
  - CS-229 Register a provider with narrow responsibilities
  - CS-230 Consume a verified provider webhook
  - CS-231 Rotate provider credentials
  - CS-232 Open an optional AItools link (built **flag-off**, switched on at Tribe 67)
  - CS-233 Exercise provider timeout and fallback
  - CS-234 Exit or disable a vendor integration
  - Cards: `pockets/tribe-007.md`
- **Owns:** `backend/modules/integrations/`.
- **Exit:**
  - Signed-webhook verification and dedupe tests.
  - Credential rotation without downtime.
  - Timeout falls back to local behaviour.
  - Vendor disable leaves unrelated tabs working.

## Stage 1 · Identity and data discipline (Tribe 8–16)

### Tribe 8 — Accounts and sessions I · source D
- **Pockets:**
  - CS-001 Create an account
  - CS-002 Rotate a refresh token
  - CS-003 Revoke a device session
  - Cards: `pockets/tribe-008.md`
- **Goal:** One account per provider identity, with fresh opaque sessions only after commit. Refresh rotation stores token digests only. Revocation is immediate.
- **Owns:** `backend/modules/identity/`, `mobile/src/features/auth/`. Actor context is a **shared contract**.
- **Needs:** D-02 (sign-in method), D-03 (minimum age).
- **Exit:**
  - Callback race test: two devices produce exactly one account.
  - Refresh reuse detection.
  - Revoked sessions denied on API and socket.
  - Logs contain no tokens (PB p.10).

### Tribe 9 — Accounts and sessions II · source D · EP-PROMPTS-04
- **Pockets:**
  - CS-004 List owned sessions
  - CS-005 Recover account access
  - CS-006 Disable compromised identity
  - Cards: `pockets/tribe-009.md`
- **Goal:** Users see and end their own sessions, recover access safely, and staff can contain a compromised account.
- **Work:** Profile, campus verification, adult eligibility and external identities stay **separately versioned** (EP-04).
- **Owns:** `identity`.
- **Exit:**
  - Permission matrix proven with multiple test users.
  - Expired, signed-out and suspended identities lose access through caches, push deep links and live connections.

### Tribe 10 — Schema evolution discipline · source E
- **Pockets:**
  - CS-151 Introduce a compatible column or table
  - CS-152 Backfill data safely in batches
  - CS-153 Build a large online index
  - CS-154 Verify a mixed-version persistence contract
  - CS-156 Retire old schema safely
  - Cards: `pockets/tribe-010.md`
  - CS-155 (sharding rehearsal) is deliberately moved to the Tribe 93 audit.
- **Goal:** Every data change after this phase is expand → backfill → switch → contract, resumable and reversible.
- **Owns:** `backend/modules/platform_schema/` (migration runner, `schema_v` convention per D-01).
- **Exit:** Paused-and-resumed backfill with matching counts, old-client write test, index build without long locks, contraction requiring separate approval.

### Tribe 11 — API protocol I · source E
- **Pockets:**
  - CS-157 Create idempotent mutation protocol
  - CS-158 Load consistent paginated collections
  - CS-159 Apply gateway caller budgets
  - Cards: `pockets/tribe-011.md`
- **Goal:** Retry-safe writes, keyset cursors that re-check authorization, and per-actor/per-campus rate budgets. Campus NAT never locks out a whole campus.
- **Owns:** `backend/modules/platform_api/` (idempotency records, cursor codec, budgets). **Shared contract.**
- **Exit:**
  - Same key → same result. Different body → typed conflict.
  - Cursor tie and insert-during-paging tests.
  - 429 includes Retry-After.

### Tribe 12 — API protocol II · source E
- **Pockets:**
  - CS-160 Enroll a versioned client build
  - CS-161 Confirm API schema contract parity
  - CS-162 Fence a degraded endpoint
  - Cards: `pockets/tribe-012.md`
- **Goal:** Clients N and N-1 both work. The published OpenAPI at `/api/openapi.json` matches reality, checked in CI. A degraded endpoint can be fenced without taking down others.
- **Owns:** `platform_api`.
- **Exit:** Contract-parity check fails on drift. Old-client fixture passes. RFC 9457 error shape is used everywhere.

### Tribe 13 — Outbox and durable delivery I · source E/U
- **Pockets:**
  - CS-163 Write state and an outbox event atomically
  - CS-164 Deliver idempotently to a consumer
  - CS-165 Lease and fence a background task
  - Cards: `pockets/tribe-013.md`
- **Goal:** No lost or phantom events. Workers never double-process. A stale worker is rejected by its fence token.
- **Owns:** `backend/modules/platform_events/`, plus the worker process. **Shared contract.**
- **Needs:** D-01 (transaction support proven at Tribe 3).
- **Exit:** Duplicate and reordered event tests, worker-kill-mid-lease test, events carry IDs only (no bodies).

### Tribe 14 — Outbox and durable delivery II · source U
- **Pockets:**
  - CS-166 Replay a limited event window
  - CS-167 Handle poison messages
  - CS-168 Pause a background capability safely
  - Cards: `pockets/tribe-014.md`
- **Owns:** `platform_events`.
- **Exit:** Bounded replay without resurrecting deleted items, dead-letter queue with age alarm, pause and resume of one consumer leaves others running.

### Tribe 15 — Data contracts and exports · source E
- **Pockets:**
  - CS-217 Register an event schema
  - CS-218 Validate a report export
  - CS-219 Redrive an out-of-date consumer schema
  - CS-220 Inspect producer and reader dependencies
  - CS-221 Test stale consumer invalidation
  - CS-222 Deprecate a contract version
  - Cards: `pockets/tribe-015.md`
- **Owns:** `backend/modules/platform_contracts/`.
- **Exit:** Schema registry validated in CI, export validation, dependency map, safe deprecation with a waiting period.

### Tribe 16 — Object storage authority · source P
- **Pockets:**
  - CS-175 Issue narrow object upload authority
  - CS-176 Grant protected object access
  - CS-177 Reconcile incomplete object uploads
  - CS-178 Check cost and origin footguns
  - CS-179 Test loss of a storage or CDN dependency
  - CS-180 Enforce lifecycle and deletion hold
  - Cards: `pockets/tribe-016.md`
- **Goal:** All uploads go through Emergent Object Storage with purpose-bound, expiring grants. Originals stay private. Orphan uploads are cleaned. Deletion holds are respected.
- **Owns:** `backend/modules/platform_storage/`. **Shared contract.**
- **Exit:** Expired and revoked grant denial, sweeper clean-up, storage-outage degrade to text, retention rules enforced.

## Stage 2 · Privacy, audience and safety base (Tribe 17–22)

### Tribe 17 — Profiles and privacy I · source F
- **Pockets:**
  - CS-019 Set profile audience
  - CS-020 Render public student card
  - CS-021 Set avatar or profile media
  - Cards: `pockets/tribe-017.md`
- **Goal:** Build the **one audience policy module** (DR S01) that every later read uses, following the audience lattice exactly.
- **Owns:** `backend/modules/policy/`, `mobile/src/features/profile/`. **Shared contract.**
- **Needs:** D-07.
- **Exit:**
  - Actor-matrix proof (13 roles) for profile fields.
  - A denial returns zero bytes.
  - The avatar uses storage grants and has metadata stripped (full derivatives come at Tribe 54–55).

### Tribe 18 — Profiles and privacy II · source F · EP-PROMPTS-26
- **Pockets:**
  - CS-022 Block a user across the system
  - CS-023 Mute a person or topic
  - CS-024 Close and erase an account
  - Cards: `pockets/tribe-018.md`
- **Goal:**
  - Block works in **both directions** everywhere. It bumps the policy epoch, invalidates projections and keeps reporting available.
  - Mute is durable.
  - Account close/erase writes tombstones that dominate replays.
- **Owns:** `policy`.
- **Exit:** Two-direction block matrix across every existing surface, block-before-queued-event test, deletion replay test.

### Tribe 19 — Reporting and review I · source F
- **Pockets:**
  - CS-133 Accept a safety report
  - CS-134 Triage reports by severity and SLA
  - CS-135 Apply moderation action
  - Cards: `pockets/tribe-019.md`
- **Goal:** Report from any object, give a neutral receipt, and run severity queues with **separate clocks** for India rules (24 h / 7 d / 2 h / 3 h). Each moderation action records a reason.
- **Owns:** `backend/modules/safety/`, moderator console screens.
- **Needs:** D-11 (tooling now, people later), D-16 (optional AI triage).
- **Exit:** Report receipt p95 ≤ 400 ms, oldest-case age shown per queue, no reporter identity leaks.

### Tribe 20 — Reporting and review II · source F
- **Pockets:**
  - CS-136 Read reviewer case evidence
  - CS-137 Appeal a moderation decision
  - CS-138 Handle approved emergency or legal action
  - Cards: `pockets/tribe-020.md`
- **Goal:** Least-data evidence access with audit. Appeals go to a different reviewer. A verified legal channel exists, because school emails are not court orders (DR SF20).
- **Owns:** `safety`.
- **Exit:** Audited evidence reads, independent appeal, escalation drill with synthetic cases.

### Tribe 21 — Abuse controls and revocation · source F
- **Pockets:**
  - CS-139 Set temporary connection restrictions
  - CS-140 Assess new publication entitlement
  - CS-141 Propagate privacy revocation eventually
  - Cards: `pockets/tribe-021.md`
- **Owns:** `safety` (restrictions) + `policy` (revocation propagation, through the shared-contract rule).
- **Exit:** Restriction honoured on every write path, measured propagation time to deny, stale-projection denial.

### Tribe 22 — Privacy rights: download, erasure, history · source F · EP-PROMPTS-37
- **Pockets:**
  - CS-142 Manage user data download request
  - CS-143 Run a scoped data erasure
  - CS-144 Read public privacy history for a user
  - Cards: `pockets/tribe-022.md`
- **Owns:** `backend/modules/privacy/`.
- **Exit:**
  - Export contains only the user's own data.
  - Erasure reconciles every module registered so far, with legal holds excepted.
  - Deletion works on mobile and web.

## Stage 3 · Colleges and Tribes (Tribe 23–27) — wave: Campus Pilot

### Tribe 23 — Campus verification I · source G · EP-PROMPTS-05
- **Pockets:**
  - CS-007 Find the right campus
  - CS-008 Verify college email
  - CS-009 Review alternate campus proof
  - Cards: `pockets/tribe-023.md`
- **Goal:**
  - A college registry with stable IDs and aliases, including the similar-name trap.
  - Email OTP through managed email. A domain alone never proves enrollment.
  - Minimal alternate proof with redaction guidance and a deletion schedule. Proof is visible to authorized reviewers only.
- **Owns:** `backend/modules/campus/`, `mobile/src/features/campus/`. **Shared contract.**
- **Needs:** D-04, D-05, D-15.
- **Exit:**
  - Two synthetic campuses.
  - Pending claims never unlock campus-only surfaces.
  - Proof files are scanned and expire.

### Tribe 24 — Campus verification II · source G
- **Pockets:**
  - CS-010 Approve campus membership
  - CS-011 Renew graduating or returning membership
  - CS-012 Correct a wrong college assignment
  - Cards: `pockets/tribe-024.md`
- **Goal:** One current verified home college per account (unique rule). Renewal with read-only grace. Alumni state. Transfers re-evaluate access immediately.
- **Owns:** `campus`.
- **Exit:**
  - Two concurrent approvals produce one winner.
  - A transfer removes stale capabilities across feed, confessions, search and push.
  - Admin audit trail.

### Tribe 25 — Twelve Tribes I · source H · EP-PROMPTS-06/07
- **Pockets:**
  - CS-013 List twelve tribe identities
  - CS-014 Assign a college to a tribe
  - CS-015 Resolve user tribe membership
  - Cards: `pockets/tribe-025.md`
- **Goal:** Seed **exactly** Tribe 01–12 with immutable IDs (idempotent seed). College-to-Tribe mapping is versioned and effective-dated. Users get their Tribe from their verified home college. A label never grants access.
- **Owns:** `backend/modules/tribes/`, `mobile/src/features/tribes/`. **Shared contract.**
- **Needs:** D-06.
- **Exit:** Seed run twice and concurrently still gives 12 Tribes. A client cannot create a 13th. A pending account sees a provisional Tribe with no internal access.

### Tribe 26 — Twelve Tribes II · source H · EP-PROMPTS-08
- **Pockets:**
  - CS-016 Approve a tribe exception
  - CS-017 Move a college between tribes
  - CS-018 Read a tribe roster safely
  - Cards: `pockets/tribe-026.md`
- **Goal:**
  - Audited exceptions.
  - College moves need an impact preview, two-person review, an effective date and rollback, and never widen old content.
  - No public or crawlable rosters.
- **Owns:** `tribes`.
- **Exit:** Simultaneous reassignment test, historic lookup, roster denial for outsiders.

### Tribe 27 — Wave exit: Campus Pilot · sources A–H (integration card)
- **Goal:** Prove the first wave works *together*, behind flags, with synthetic users.
- **Checks:**
  - Acceptance journey **#1**: a new fresher with an alternate address avoids the similarly named college trap.
  - Synthetic membership matrix across 2 campuses and 12 Tribes.
  - Five tabs with honest empty states. Accessibility pass. Every flag reversible.
- **Owns:** only `docs/evidence/tribe/phase-027/` and new cross-pocket checks. **No feature code** — any defect becomes a repair pocket in its home phase.
- **Exit:** PB p.20 Campus Pilot exit proof (stable IDs, synthetic membership matrix, accessibility, reversible flags).

## Stage 4 · Campus content (Tribe 28–46) — wave: Campus Marketplace of Ideas

> **Insert, Tribe 27A: Design System v2 "lucid UI"** (D-96). Details are in `12-roadmap-additions-instagram-class.md`.

### Tribe 28 — Posts I: drafts, publish, edit · source I · EP-PROMPTS-09/10
- **Pockets:**
  - CS-037 Save draft posts
  - CS-038 Publish a mixed post
  - CS-039 Edit post caption and audience
  - Cards: `pockets/tribe-028.md`
- **Goal:**
  - Drafts are private and owner-only.
  - The Create flow requires an explicit destination and audience, and the final screen says exactly who can see the post.
  - Publish succeeds only after the policy, moderation and media checks.
  - A retry always produces exactly one post.
- **Owns:** `backend/modules/content/`, `mobile/src/features/create/`.
- **Exit:** Draft and publish state tests, actor matrix, duplicate-submit test, audience reset on context change (PB p.11).

### Tribe 29 — Posts II: permalink, archive, delete · source I
- **Pockets:**
  - CS-040 Load a post permalink
  - CS-041 Archive or delete a post
  - Cards: `pockets/tribe-029.md`
  - CS-042 is moved to Tribe 55, after the photo pipeline exists.
- **Owns:** `content`.
- **Exit:** Stable links, deep links that re-authorize, tombstones dominate projections.

### Tribe 30 — Home feed I · source J · EP-PROMPTS-11/12
- **Pockets:**
  - CS-049 Load an original home feed
  - CS-050 Paginate an existing feed
  - CS-051 Generate low-degree fanout
  - Cards: `pockets/tribe-030.md`
- **Goal:**
  - A policy-first mixed feed (media, Q&A, short notes) with a source label on each item.
  - Fan-out on read first, with opaque versioned cursors.
  - A Following/Latest lens.
- **Owns:** `backend/modules/feed/`, `mobile/src/features/home/`.
- **Exit:**
  - Blocked and removed items are absent on reload and deep link.
  - Ties and inserts during paging handled.
  - First page p95 ≤ 450 ms on the synthetic set (proposed).
  - Low-bandwidth preview works.

### Tribe 31 — Home feed II · source J
- **Pockets:**
  - CS-052 Merge high-degree sources
  - CS-053 Record a feed preference
  - CS-054 Promote a ranking candidate
  - Cards: `pockets/tribe-031.md`
- **Goal:**
  - Hybrid source merge stays **flag-off until measured** (AR p.64).
  - Durable hide/mute preferences.
  - Explainable rank v1 with author/type caps and a small exploration slice. Chronological fallback.
- **Owns:** `feed`.
- **Exit:** Ranking never adds an unauthorized item. Each rank reason is from an allowlist. Opting out leaves a chronological feed.

### Tribe 32 — Cache and observability controls · source W
- **Pockets:**
  - CS-169 Cache a safe public read
  - CS-170 Use a restricted derived cache
  - CS-171 Mitigate a stampede on hot reads
  - CS-172 Define dependency latency tracing
  - CS-173 Read service health by cell and campus tier
  - CS-174 Disable an experiment or cache family
  - Cards: `pockets/tribe-032.md`
- **Goal:** Caching only where it's safe. Tracing and health views without personal data. Every cache family can be switched off.
- **Owns:** `backend/modules/obs/`.
- **Exit:** A cache hit never overrides a tombstone, a cold-cache test passes, and logs contain no bodies, URLs or tokens (DR PL37).

### Tribe 33 — Comments and voting I · source K · EP-PROMPTS-13
- **Pockets:**
  - CS-043 Add top-level comments
  - CS-044 Reply to a comment
  - CS-045 Load a thread by order
  - Cards: `pockets/tribe-033.md`
- **Goal:** Threads inherit the audience (stricter is allowed, broader never), apply block rules, and keep deterministic order.
- **Owns:** `backend/modules/discussion/`.
- **Exit:** Removed-parent and locked-thread tests, mid-thread revocation, safe notification previews.

### Tribe 34 — Comments and voting II · source K · EP-PROMPTS-14
- **Pockets:**
  - CS-046 Cast or change a vote
  - CS-047 Remove and restore a comment
  - CS-048 Reconcile reaction aggregates
  - Cards: `pockets/tribe-034.md`
- **Goal:** Votes are informational only. Counters are rebuildable. Who reacted is never revealed after access is revoked.
- **Owns:** `discussion`.
- **Exit:** Parallel-toggle and out-of-order-replay counter test, reconciliation job.

### Tribe 35 — Pages and club roles I · source K · EP-PROMPTS-15
- **Pockets:**
  - CS-025 Create a college page
  - CS-026 Invite a page administrator
  - CS-027 Transfer page ownership
  - Cards: `pockets/tribe-035.md`
- **Goal:** Three page types (institution, verified affiliated, independent with a labelled relationship). Each has an owner, delegates, recovery and an acknowledged transfer trail.
- **Owns:** `backend/modules/pages/`.
- **Exit:** Role-negative mutations, dual-ownership transition test, old officers lose access.

### Tribe 36 — Pages and club roles II · source K
- **Pockets:**
  - CS-028 Publish as page
  - CS-029 View public club page
  - CS-030 Investigate page impersonation
  - Cards: `pockets/tribe-036.md`
- **Owns:** `pages`.
- **Exit:** Page attribution is separate from the personal author, the public view shows no private scope, and an impersonation case flow exists.

### Tribe 37 — Clubs and events I · source K
- **Pockets:**
  - CS-121 Register a campus club
  - CS-122 Schedule a campus event
  - CS-123 RSVP under a capacity limit
  - Cards: `pockets/tribe-037.md`
- **Goal:**
  - Structured event card with a pinned time zone and the full lifecycle.
  - RSVPs are private by default. Capacity is checked under a lock, so there is never a double final seat.
- **Owns:** `backend/modules/events/`, `mobile/src/features/events/`.
- **Exit:** 50 parallel RSVPs for 10 seats → exactly 10. Corrections notify attendees (DR P13).

### Tribe 38 — Clubs and events II · source K
- **Pockets:**
  - CS-124 Cancel or promote waitlist spot
  - CS-125 Read discoverable campus events
  - CS-126 Finish campus event and attendance report
  - Cards: `pockets/tribe-038.md`
- **Owns:** `events`.
- **Exit:** Waitlist promotions expire (no phantom seats), the attendance export is understandable, and RSVPs are never counted as attendance.

> **Insert, Tribe 38A: Inter-college rivalry** (D-96). Details are in `12-roadmap-additions-instagram-class.md`.

### Tribe 39 — Tribe resources I: intake, scan, review · source L · EP-PROMPTS-16
- **Pockets:**
  - CS-091 Submit a moderated resource
  - CS-092 Scan and classify a resource
  - CS-093 Assign tribe community review
  - Cards: `pockets/tribe-039.md`
- **Goal:**
  - Private upload with a rights acknowledgement, a curated MIME list and tight size limits.
  - Quarantine and scan.
  - Assignment to a steward.
- **Owns:** `backend/modules/library/`.
- **Exit:** Pending, oversized and unscanned files are never listed, previewed or downloadable. Synthetic files only.

### Tribe 40 — Tribe resources II: decide, publish, withdraw · source L · EP-PROMPTS-17/18
- **Pockets:**
  - CS-094 Approve or reject one exact revision
  - CS-095 Publish the approved download
  - CS-096 Withdraw and appeal a decision
  - Cards: `pockets/tribe-040.md`
- **Goal:** Approval is bound to one immutable revision. Withdrawal is timed across app, search and delivery grants.
- **Owns:** `library`.
- **Exit:** Concurrent approve and deny resolves atomically. Time from withdrawal to denial is measured on every surface (PB p.12).

### Tribe 41 — Search and directories I · source U · EP-PROMPTS-35
- **Pockets:**
  - CS-055 Query a college or tribe
  - CS-056 Search posts and pages
  - CS-057 Serve an autocomplete menu
  - Cards: `pockets/tribe-041.md`
- **Goal:**
  - Index only approved content classes. **Never DMs, dating, confession authorship or verification papers.**
  - Counts and snippets come from authorized results only.
  - Hindi, English and Hinglish tolerant.
- **Owns:** `backend/modules/search/`.
- **Exit:** Seeded visible/invisible objects test, no "hidden results exist" signal, p95 ≤ 400 ms (proposed).

### Tribe 42 — Search and directories II · source U
- **Pockets:**
  - CS-058 Reindex content online
  - CS-059 Save a private discovery query
  - CS-060 Suppress stale search data
  - Cards: `pockets/tribe-042.md`
- **Owns:** `search`.
- **Exit:** Deletion and revocation propagation measured. An index outage falls back to a bounded eligible query, never a full scan.

### Tribe 43 — Notifications I: preferences and inbox · source U · EP-PROMPTS-36
- **Pockets:**
  - CS-115 Set notification preferences
  - CS-116 Materialize an inbox event
  - CS-117 Read inbox and mark events
  - Cards: `pockets/tribe-043.md`
- **Goal:** The in-app inbox is the source of truth. Classes: correction, event, social, moderation, reminders. Quiet hours. Deep links re-authorize.
- **Owns:** `backend/modules/notify/`, `mobile/src/features/inbox/`. **Shared contract.**
- **Exit:** Inbox p95 ≤ 400 ms (proposed). A revoked recipient gets no item.

### Tribe 44 — Notifications II: push and incident pause · source U
- **Pockets:**
  - CS-118 Deliver privacy-preserving push
  - CS-119 Rotate and remove push tokens
  - CS-120 Pause campaigns during an incident
  - Cards: `pockets/tribe-044.md`
- **Goal:** Content-neutral push (no private subject on the lock screen, no abusive usernames). Tokens are revoked on logout. A global pause exists.
- **Owns:** `notify`.
- **Needs:** D-15.
- **Exit:** Push payload audit, logout revocation, pause keeps the inbox working. Real-device check is a human step.

### Tribe 45 — Experiments and privacy-safe analytics · source W
- **Pockets:**
  - CS-211 Register a campus-cluster experiment
  - CS-212 Log minimal randomized exposure
  - CS-213 Measure college activation and retention
  - CS-214 Audit ranking and moderation disparities
  - CS-215 Enforce optional analytics consent and deletion
  - CS-216 Stop a poorly performing treatment
  - Cards: `pockets/tribe-045.md`
- **Goal:** Measure the books' primary outcome, **Weekly Verified Students with a Meaningful Campus Action**, with consent, small-cell suppression, and no sensitive data.
- **Owns:** `backend/modules/analytics/`.
- **Needs:** D-24.
- **Exit:** Pre-registered experiment ledger, consent withdrawal deletes data, guardrail-stop drill.

### Tribe 46 — Wave exit: Campus Marketplace of Ideas · sources I–L + F + U (integration card)
- **Checks:**
  - Acceptance journeys **#2** (trip after a moved event), **#3** (inter-college collaboration), **#4** (noisy first-class question in Hinglish/Hindi), **#5** (private club info with pending file approval), **#6** (dated club succession).
  - Policy-first content, original design, accessible publishers, reliable withdrawal (PB p.20).
- **Owns:** evidence and cross-pocket checks only.
- **Exit:**
  - All five journeys pass for the synthetic cohort.
  - ≥ 90% correct audience prediction in a moderated usability check (human step).

## Stage 5 · Voices and connections (Tribe 47–53) — wave: Campus Voices and Connections

### Tribe 47 — Social graph I · source N · EP-PROMPTS-21
- **Pockets:**
  - CS-031 Follow a public profile
  - CS-032 Request access to private profile
  - CS-033 Accept or decline follow requests
  - Cards: `pockets/tribe-047.md`
- **Owns:** `backend/modules/graph/`, `mobile/src/features/connections/`.
- **Exit:** Unique directed edges, reciprocal-request race, block closes pending requests, withdrawn invites dead on old devices.

### Tribe 48 — Social graph II · source N
- **Pockets:**
  - CS-034 Unfollow a relationship
  - CS-035 Read follower or following list
  - CS-036 Rebuild relationship counts
  - Cards: `pockets/tribe-048.md`
- **Goal:** Friend-of-friend suggestions are opt-in only. Lists never load all rows and then filter.
- **Owns:** `graph`.
- **Exit:** List privacy per actor matrix, count rebuild.

### Tribe 49 — Conversations and chat I · source N · EP-PROMPTS-22
- **Pockets:**
  - CS-109 Create a chat with explicit eligibility
  - CS-110 Send a message once
  - CS-111 Fetch authorized conversation history
  - Cards: `pockets/tribe-049.md`
- **Goal:**
  - Message requests need acceptance. No anonymous DMs.
  - Each message gets a room sequence plus a client ID. Acknowledge only after commit. Catch up by cursor.
- **Owns:** `backend/modules/chat/`.
- **Exit:**
  - Duplicate retry on two devices gives one message.
  - Chat commit p95 ≤ 250 ms (proposed).
  - Blocked content is denied.

### Tribe 50 — Conversations and chat II · source N
- **Pockets:**
  - CS-112 Update unread and delivery markers
  - CS-113 Reconnect subscriptions at scale
  - CS-114 Moderate or report a message
  - Cards: `pockets/tribe-050.md`
- **Goal:** Separate queued, sent, delivered and read states. Reconnect with jitter and `resync_required`. Typing and presence are dropped first.
- **Owns:** `chat`.
- **Exit:** Reconnect storm test (synthetic), report from a message, push never implies read.

### Tribe 51 — Campus confessions I · source M · EP-PROMPTS-19
- **Pockets:**
  - CS-097 Save a private confession draft
  - CS-098 Submit text for moderated confession
  - CS-099 Read a segmented confession zone
  - Cards: `pockets/tribe-051.md`
- **Goal:**
  - **Campus-only, text-only, pre-moderated** publication queue with a rotating pseudonym.
  - No URLs, attachments, locations or guess-who. Daily cap.
  - The draft is held if screening is down.
- **Owns:** `backend/modules/confessions/` (authorship stored apart, restricted).
- **Needs:** D-08, D-11.
- **Exit:** Confession tests 1, 2 and 5 from AR p.106. Campus B sees nothing. The body never appears in notifications.

### Tribe 52 — Campus confessions II · source M · EP-PROMPTS-20
- **Pockets:**
  - CS-100 Reply without unmasking identities
  - CS-101 Handle an urgent confession report
  - CS-102 Seal or release exceptional author evidence
  - Cards: `pockets/tribe-052.md`
- **Goal:** Identity bridge with two-person approval, case ID, supervisor sign-off and expiry. Urgent reports go to the Trust & Safety process.
- **Owns:** `confessions`.
- **Exit:** Confession tests 3, 4 and 6. Negative-role attempts to reveal identity all fail. Audit fields contain no secrets.

### Tribe 53 — Wave exit: Campus Voices and Connections · sources M, N (integration card)
- **Checks:**
  - Acceptance journey **#8** (reporter follow-up on a campus confession).
  - Operator review for DMs and confessions (PB p.19).
  - Campus boundary, privacy, block and response tests.
  - Stable direct links.
- **Owns:** evidence only.
- **Exit:** PB p.20 exit proof. Confessions stay **flag-off** for real users until D-08/D-11 approval.

## Stage 6 · Media and play (Tribe 54–62) — wave: Media and Play

### Tribe 54 — Photos I · source P · EP-PROMPTS-27
- **Pockets:**
  - CS-061 Reserve private photo ingestion
  - CS-062 Check and normalize an image
  - CS-063 Build and distribute picture variants
  - Cards: `pockets/tribe-054.md`
- **Goal:** Upload intent → quarantine → checksum → orientation baked in → **location metadata stripped** → finite derivative profiles (thumbnail, JPEG/WebP). Alt text required.
- **Owns:** `backend/modules/media_photo/`, `mobile/src/features/media/`.
- **Exit:** Transform checksums, cancelled/replayed upload tests, orphan clean-up, low-network UI.

### Tribe 55 — Photos II · source P/I
- **Pockets:**
  - CS-064 Resolve image delivery
  - CS-065 Replace a photo without breaking existing posts
  - CS-066 Remove a photo and derivatives
  - CS-042 Reprocess post attachments
  - Cards: `pockets/tribe-055.md`
- **Owns:** `media_photo` (+ `content` attachment adapter, via the shared-contract rule).
- **Exit:** Derivatives inherit scope, revocation is timed, and photo posts through Create work end to end.

### Tribe 56 — Video on demand I · source Q · EP-PROMPTS-28
- **Pockets:**
  - CS-067 Register video upload
  - CS-068 Transcode adaptive renditions
  - CS-069 Authorize player startup
  - Cards: `pockets/tribe-056.md`
- **Goal:** Short clips through the owner's video provider. Never "posted" until variants are ready. No user video bytes through the API.
- **Owns:** `backend/modules/media_video/`.
- **Needs:** D-12 (owner account + hard budget cap).
- **Exit:** Webhook signature and dedupe checks. A partial transcode is never published. Financial stop switch.

### Tribe 57 — Video on demand II · source Q · EP-PROMPTS-29
- **Pockets:**
  - CS-070 Switch quality and resume playback
  - CS-071 Create captions and accessibility tracks
  - CS-072 Unpublish video and rights claims
  - Cards: `pockets/tribe-057.md`
- **Owns:** `media_video`.
- **Exit:** H.264/AAC ABR with a low-data option, no default autoplay audio, Hindi/English captions, expired-grant denial.

> **Inserts, Tribes 57A–57D:** Stories, Reels, long-form video and channels, and Chat III (D-96). Details are in `12-roadmap-additions-instagram-class.md`.

### Tribe 58 — Live events I · source R · EP-PROMPTS-30
- **Pockets:**
  - CS-073 Schedule an authorized live event
  - CS-074 Start host stage securely
  - CS-075 Join large audience playback
  - Cards: `pockets/tribe-058.md`
- **Goal:** Organizer-controlled live for a verified audience, bound to a Page or event. Small interactive stage and broadcast audience kept separate.
- **Owns:** `backend/modules/live/`.
- **Needs:** D-13 (owner account + cap).
- **Exit:** Audience denial, reconnect, capacity cap, webhook replay, one authorized rehearsal with caps.

### Tribe 59 — Live events II · source R · EP-PROMPTS-31
- **Pockets:**
  - CS-076 Moderate a live chat room
  - CS-077 End or emergency stop live output
  - CS-078 Publish a replay after moderation
  - Cards: `pockets/tribe-059.md`
- **Goal:**
  - A staffed moderator.
  - An **emergency stop with a recorded reason**, and a closed stream can never come back.
  - Replay only with consent, as a new reviewed asset.
- **Owns:** `live`.
- **Exit:** Synthetic emergency-stop drill with time-to-denial measured, stale token denial, audited replay.

### Tribe 60 — Games I · source S
- **Pockets:**
  - CS-079 Create a turn-based match
  - CS-080 Accept or decline game invitation
  - CS-081 Commit an authoritative move
  - Cards: `pockets/tribe-060.md`
- **Goal:** One **no-stakes**, opt-in, asynchronous trivia/match-up attached to an occasion. The server decides seats and time, and clients send intent only.
- **Owns:** `backend/modules/games/`.
- **Exit:** Duplicate, late and invalid move tests. The device clock never decides a result.
- **Assets:** game sounds and 2D pieces follow `skills/free-assets/SKILL.md` (D-30). Kenney Interface Sounds (CC0) is the first candidate. Each file needs a manifest record and design review.

### Tribe 61 — Games II · source S · EP-PROMPTS-32
- **Pockets:**
  - CS-082 Resume an interrupted game
  - CS-083 Settle leaderboards independently
  - CS-084 Stop a compromised or harmful game mode
  - Cards: `pockets/tribe-061.md`
- **Owns:** `games`.
- **Exit:** Leaderboard rebuilt from finalized results. Public winners only with consent. Mode kill switch.

### Tribe 62 — Wave exit: Media and Play · sources P–S (integration card)
- **Checks:**
  - Acceptance journey **#10** (cancelled Live, no replay).
  - Media release sequence M0–M4 and G1 gates (AR p.77–78).
  - Budgets and stop switches.
  - Operator review for live.
- **Owns:** evidence only.
- **Exit:** PB p.20 Media and Play exit proof (asset lifecycle, stage/broadcast variants, tested emergency stop, limits).

## Stage 7 · Personal tools (Tribe 63–67) — wave: Personal Tools

> **Insert, Tribe 62A: First APK (M-APK1), the owner's first look** (D-96). Details are in `12-roadmap-additions-instagram-class.md`.

### Tribe 63 — Google Drive I: connect, pick, import · source T · EP-PROMPTS-33
- **Pockets:**
  - CS-085 Connect personal Google Drive
  - CS-086 Pick a specific Drive file
  - CS-087 Import a selected file privately
  - Cards: `pockets/tribe-063.md`
- **Goal:**
  - **`drive.file` scope only**, through Google Picker, with a separate OAuth project. One-shot foreground, no refresh grant preferred.
  - `canDownload` checked. Pilot covers PDFs and raster images.
- **Owns:** `backend/modules/drive/`.
- **Needs:** D-14.
- **Exit:** Scope proof (broader scopes rejected in CI), no token in logs or URLs, wrong-account test.

### Tribe 64 — Google Drive II: link, disconnect, erasure · source T · EP-PROMPTS-34
- **Pockets:**
  - CS-088 Open an original-permission link
  - CS-089 Disconnect Drive consent
  - CS-090 Resolve provider removal or user erasure
  - Cards: `pockets/tribe-064.md`
- **Goal:** Link vs copy are separate paths. Disconnect revokes and stops jobs but never changes Drive sharing. Publishing a copy uses the ordinary Tribe-file review path.
- **Owns:** `drive`.
- **Exit:** Revoke and abort test, source-deleted state, the feature-disabled app still builds.

### Tribe 65 — Campus opportunities · source B
- **Pockets:**
  - CS-127 Submit a campus opportunity
  - CS-128 Approve verified listing
  - CS-129 Filter active opportunity listings
  - CS-130 Express private interest in an opportunity
  - CS-131 Close expired or misleading listings
  - CS-132 Export aggregate opportunity outcomes
  - Cards: `pockets/tribe-065.md`
- **Owns:** `backend/modules/opportunities/`.
- **Needs:** D-23.
- **Exit:** Verified-listing gate, private interest, expiry, aggregate-only export with small-cell suppression.

### Tribe 66 — Client resilience and accessibility · source V
- **Pockets:**
  - CS-146 Load low-data feed shell
  - CS-147 Preserve drafted work on backgrounding
  - CS-148 Support screen reader and low contrast settings
  - CS-149 Collect safe mobile performance signals
  - CS-150 Recover from a broken app build
  - Cards: `pockets/tribe-066.md`
- **Goal:**
  - Low-end Android on unstable networks: small shell, lazy media, reduced motion, local drafts.
  - Wipe on logout. Re-auth state for protected offline content.
- **Owns:** `mobile/src/features/client/` (+ shell via the shared-contract rule).
- **Exit:** Acceptance journey **#9** (slow-network copy and recovery). Device/browser matrix. Real low-end device check is a human step.

### Tribe 67 — Wave exit: Personal Tools · sources T, V, C · EP-PROMPTS-40
- **Goal:** Switch on the AItools editorial link (CS-232, built at Tribe 7) in the agreed place. No identity, data or compute is shared.
- **Checks:**
  - Real opt-in/revoke for Drive.
  - Clean feature-disabled application.
  - The AItools link degrades safely when unreachable.
- **Owns:** evidence + the AItools link flag value.
- **Exit:** PB p.20 Personal Tools exit proof.

## Stage 8 · Adult lane, closed flag (Tribe 68–70) — wave: Adult Lane Pilot

### Tribe 68 — Adult dating lane I (closed flag) · source O · EP-PROMPTS-23/24
- **Pockets:**
  - CS-103 Enable a private adult dating profile
  - CS-104 Discover eligible dating candidates
  - CS-105 Express interest without sending text
  - Cards: `pockets/tribe-068.md`
- **Goal:**
  - A separate lane, **off by default**, verified adults only. Age states with fail-closed checks. No inferred gender.
  - The man sends one structured interest signal with no text. Cap, cool-down, no re-interest after dismiss.
  - Coarse area only.
- **Owns:** `backend/modules/dating/`, `mobile/src/features/dating/`. Separate records, telemetry and notifications from the social graph.
- **Needs:** D-09, D-10 (synthetic age states only until approved).
- **Exit:** Underage, unknown and revoked actors denied on every path, including push, search and sockets. Filter-probing cannot infer a withdrawn profile.

### Tribe 69 — Adult dating lane II (closed flag) · source O · EP-PROMPTS-25
- **Pockets:**
  - CS-106 Allow the woman to send the first message
  - CS-107 Decline, expire or unmatch
  - CS-108 Remove dating data and escalate abuse
  - Cards: `pockets/tribe-069.md`
- **Goal:**
  - **Only the woman's first message opens the conversation**, inserted atomically. Every bypass route is denied (general DM route, old client, captions, stickers, scheduled sends).
  - Block wins. Reports work after unmatch.
- **Owns:** `dating`.
- **Exit:**
  - Simultaneous first-message race.
  - Revocation between read and commit.
  - A denied send leaves no message and no event (EP-PROMPTS-25).

### Tribe 70 — Wave exit: Adult Lane design proof and build freeze · sources O, Z
- **Checks:**
  - Acceptance journey **#7** (dating eligibility and consent) on synthetic adults.
  - Full server policy across APIs and realtime, with denial stress tests (PB p.20). The lane stays **closed** to real users.
  - **Build freeze:** every pocket from Tribe 1–69 is Completed or Blocked with a reason, every flag is at its approved value, every saved check is green, and the full ledger is exported.
- **Owns:** evidence only.
- **Exit:** A signed freeze manifest (commit, flags, schema revision, ledger) that the audits will use.
