# Tribe 71–100 · Audit and checking roadmap

The owner's rule: **the last 30 phases are only for auditing and checking.** They start from the Tribe 70 freeze manifest.

## 0. Rules for every audit phase

1. **Read and test only.** An audit never edits feature code. It may add checks, fixtures and evidence under `docs/evidence/tribe/phase-<NNN>/` and the test harness.
2. **A finding becomes a repair pocket.** Each defect is written as `R-<NNN>-<n>`, linked to the pocket (CS-id) that owns it. It is fixed in that pocket's module with the repair prompt (PB p.19). Then the audit's failing check is re-run. The audit is not Completed until every P0/P1 finding is fixed or the owner accepts it in writing as a risk.
3. **Severity:**
   - **P0** = someone sees what they shouldn't, data is lost, or a safety rule is bypassed.
   - **P1** = a core journey is broken.
   - **P2** = degraded.
   - **P3** = cosmetic.
4. **Honest labels:** every result is Observed, Modeled or Blocked (PB p.17). Unexecuted means unverified.
5. **Where it runs:** Local preview with synthetic data unless the audit says *Staging* (needs D-17 plus a founder approval sheet).
6. **Order matters:** domain audits (71–86) → cross-cutting (87–90) → resilience and scale (91–94) → readiness (95–98) → launch and handoff (99–100).
7. **Report format** (one file per audit):
   - scope and freeze commit
   - checks run, each with command and exit code
   - results table
   - findings with severity
   - repair pockets opened and closed
   - remaining risks
   - sign-off line for the owner

---

## A. Regression and domain audits (Tribe 71–86)

### Tribe 71 — Audit: full regression and inherited-app suite
- **Checks:** Re-run every saved check from Tribe 1–70 from a clean checkout. Then the AR p.113–115 suite:
  - signup/login/reset, feed read/write, campus search, notifications, ordinary DMs, offline/basic navigation, background work, deletion
  - isolation checks: Drive off, Tribe publishing paused, confessions paused, dating outage — each must leave the rest working
- **Pass bar:** 100% of saved checks green. Every isolation check holds.
- **Output:** baseline regression bundle that all later audits compare against.

### Tribe 72 — Audit: identity, sessions and actor context (D, EP-04)
- **Checks:** Account collision, refresh reuse, revocation through caches, sockets, push deep links and jobs. Suspended and deleted identities. Provider outage state. No tokens in logs.
- **Method:** Role, data and audience proof prompt (PB p.18) applied to identity.
- **Pass bar:** zero stale-access successes.

### Tribe 73 — Audit: colleges, membership and verification (G, EP-05)
- **Checks:**
  - Pending and forged claims never unlock campus surfaces.
  - Transfer and revocation apply at once (feed, confessions, search, push).
  - Proofs are visible only to authorized reviewers and are deleted on schedule.
  - Similar-name trap.
  - Verification rejection disparities by campus (AR p.13, 22).
- **Pass bar:** zero false accepts in privacy fixtures (AR p.25).

### Tribe 74 — Audit: Twelve Tribes and the audience lattice (H, F)
- **Checks:**
  - Exactly 12 Tribes, and no 13th via any path.
  - College move: impact preview, two-person review, no widening of old content.
  - **Full 13-role actor matrix** × every protected field and asset × every enforcement point (mutation, stored state, projection, direct read, cache, search, notifications, realtime, logs, exports) (PB p.18).
- **Pass bar:** 100% enforcement. Any P0 here blocks every launch.

### Tribe 75 — Audit: block, report and moderation (F)
- **Checks:**
  - Block works in both directions on every surface (AR p.104–105).
  - The report-before-block evidence order.
  - Reports possible after block or unmatch.
  - Neutral receipts.
  - Separate queue clocks for 24 h / 7 d / 2 h / 3 h.
  - Oldest-case age per queue.
  - Appeals go to a different reviewer.
  - Emergency and legal channel.
- **Pass bar:** zero block leaks. Every clock is visible and correct.

### Tribe 76 — Audit: privacy rights, deletion and retention (F, EP-37)
- **Checks:**
  - Export contains own data only.
  - Erasure reconciles every module. Tombstones survive replay and restore.
  - Legal holds are honoured. Retention timers match policy.
  - Observability scrubbing: no bodies, URLs or tokens in logs (DR PL37).
- **Pass bar:** zero resurrections. Zero personal data in logs or evidence.

### Tribe 77 — Audit: posts, Home feed and ranking (I, J)
- **Checks:**
  - Eligibility before ranking.
  - Cursor ties and inserts during paging.
  - Chronological fallback.
  - Rank reasons come from the allowlist only.
  - Author/type caps. Opt-out of behavioural ranking.
  - Duplicate submit produces one post.
  - Manual feed audit before any learned ranking (AR p.15).
- **Pass bar:** zero unauthorized items in 10,000 synthetic feed loads (estimate). Feed p95 against the proposed 450 ms, labelled Observed.

### Tribe 78 — Audit: discussion, pages, clubs and events (K)
- **Checks:**
  - Counter reconciliation.
  - Thread audience inheritance.
  - Page ownership transfer: old officers lose access.
  - Impersonation flow.
  - RSVP capacity under parallel load, waitlist expiry, no phantom seats.
  - Event corrections notify attendees. Attendance is never inferred from RSVP.
- **Pass bar:** zero double-booked final seats. Zero leaked private event details.

### Tribe 79 — Audit: Tribe files, storage and delivery grants (L, P storage)
- **Checks:**
  - Withdrawal-to-denial time on every surface (app, search, origin, CDN, previously issued link).
  - Quarantine never served.
  - A replacement never inherits approval.
  - Orphan clean-up.
  - Storage-loss degrade (CS-179 re-run).
- **Pass bar:** denial within the documented revocation window, measured.

### Tribe 80 — Audit: search and notifications (U)
- **Checks:**
  - No snippets, counts or suggestions from unauthorized results.
  - Never-index list honoured: DMs, dating, confession authorship, verification papers.
  - Index-outage fallback.
  - Push payloads content-neutral. Tokens revoked on logout.
  - Deep links re-authorize. Quiet hours.
- **Pass bar:** zero sensitive tokens found in index or push payload scans.

### Tribe 81 — Audit: connections and chat (N)
- **Checks:**
  - Ack after commit, seq gaps, duplicate retries, reconnect storm with `resync_required`.
  - Block closes threads.
  - Message reports.
  - Typing and presence dropped first under load.
  - No end-to-end-encryption claims in the UI.
- **Pass bar:** zero lost acknowledged messages. Zero blocked-contact deliveries.

### Tribe 82 — Audit: campus confessions (M)
- **Checks:** The six required tests (AR p.106), identity-bridge negative roles, no body in notifications, hold when review coverage fails, daily cap. Operator review (PB p.19).
- **Pass bar:** all six tests pass and zero identity leaks. Real-user opening still needs D-08/D-11 approval.

### Tribe 83 — Audit: adult dating lane (O)
- **Checks:**
  - First-message contract (AR p.103–104) on every route: GIF captions, stickers, voice invites, scheduled sends, push, callbacks, support tools, migrations.
  - Race and epoch tests. Age-state matrix with fail-closed outage.
  - Store drills: a minor on an old client opens a dating link; an interest is queued before a block.
  - Metrics never optimise interests or spend.
  - Operator review.
- **Pass bar:** zero male-initiated messages under any path. Real-user opening needs D-09, D-10 and D-11 plus store review.

### Tribe 84 — Audit: photos and video (P, Q)
- **Checks:**
  - Location and metadata stripped.
  - Derivatives inherit scope.
  - Partial transcodes never published. Webhook forgery blocked.
  - Captions present. Low-data ABR. No default autoplay audio.
  - Revoke timing.
  - Video finance reconciles to invoices (DR M31).
- **Pass bar:** zero metadata leaks. Zero unmoderated originals served.

### Tribe 85 — Audit: live events and games (R, S)
- **Checks:**
  - Emergency-stop drill: time to denial; a closed stream never resurrects.
  - Replay only with consent.
  - Quota and caps.
  - Games: server-authoritative moves and clock, leaderboard rebuild, no stakes, no redeemables, public winners only with consent.
- **Pass bar:** stop drill within target. Zero client-decided results.

### Tribe 86 — Audit: Drive, integrations and AItools isolation (T, C, CS-232)
- **Checks:**
  - `drive.file` only (broader scopes rejected in CI).
  - No refresh tokens stored. Disconnect aborts jobs. Sharing never changed.
  - Webhook verification, credential rotation, vendor exit.
  - The AItools link carries no identity, data or scripts.
- **Pass bar:** zero tokens in logs, URLs or analytics. Vendor-disable leaves other tabs fully working.

## B. Cross-cutting audits (Tribe 87–90)

### Tribe 87 — Audit: security and threat review
- **Checks:**
  - Authorization per endpoint (OpenAPI-driven): IDOR, mass assignment, injection, rate limits.
  - Secrets handling. Admin separated from public routes. Privilege separation per runtime identity.
  - Upload content-type abuse. SVG/HTML never on the app origin.
  - Dependency audit.
  - Mobile secure storage.
  - Skill: `skills/app-security`. Independent security audit run.
- **Pass bar:** zero open P0/P1 security findings.

### Tribe 88 — Audit: accessibility, design and device matrix (B, V)
- **Checks:**
  - WCAG 2.2 AA: touch targets, screen reader, focus, captions, contrast, large text, reduced motion.
  - Design review of every screen (≥ 16/20, no P0/P1, skill `skills/design-review`).
  - Hindi, Hinglish and other-script rendering.
  - Low-end Android and unstable-network matrix (human device step).
- **Pass bar:** usability targets (AR p.25): ≥ 80% independent task completion and ≥ 90% correct audience prediction in a moderated test (human step).

### Tribe 89 — Audit: data layer, query plans and DDL review (A, E, W)
- **Checks:**
  - Read-only query audit (PB p.24): shapes, indexes, keyset vs offset, row-estimate errors, pool waits.
  - DDL/index plan review without applying (PB p.25).
  - Integrity census for every uniqueness and partial rule.
  - If D-01 = MongoDB: re-prove every row of the mapping table (`../03-emergent-fit.md` §3).
- **Pass bar:** every hot route has an indexed plan. Zero integrity violations.

### Tribe 90 — Audit: migration rehearsal and mixed-version compatibility (E, X, EP-39)
- **Checks:**
  - Expand-contract rehearsal on disposable data.
  - Pause at the first commit, mid-batch and after commit, then resume.
  - Old clients (N-1) writing during migration.
  - Measured timings.
  - Restore with tombstones replayed first.
  - Forward-fix vs rollback decision recorded (PB p.26).
- **Pass bar:** zero corrupted flows. Contraction only with separate approval.

## C. Resilience and scale audits (Tribe 91–94)

### Tribe 91 — Audit: backup, restore and recovery objectives · CS-187–192
- **Pockets:**
  - CS-187 Create protected metadata backups
  - CS-188 Restore into isolation
  - CS-189 Recover an object manifest
  - CS-190 Fail over a region safely (rehearsal only where supported)
  - CS-191 Report actual recovery objectives
  - CS-192 Stop a faulty restore or drill
  - Cards: `pockets/tribe-091.md`
- **Where:** Staging (D-17).
- **Pass bar:** observed RPO/RTO reported against proposed targets (zone RTO ≤ 10 min, region RTO ≤ 8 h / RPO ≤ 1 h). A restore never revives deleted data or revoked grants. Unproven region failover is labelled Blocked, never claimed.

### Tribe 92 — Audit: workload model and capacity qualification · CS-181–186 · EP-38
- **Pockets:**
  - CS-181 Define a 1 million DAU workload
  - CS-182 Define a 10 million DAU workload
  - CS-183 Run 1M concurrent session qualification
  - CS-184 Run 10M concurrent design qualification
  - CS-185 Measure capacity and saturation curves
  - CS-186 Publish a scoped capacity statement
  - Cards: `pockets/tribe-092.md`
- **Method:** Workload acceptance prompt (PB p.17) and capacity workbook (AR p.117–122). Baseline, peak, spike, soak, reconnect surge and one recovery exercise, on an approved target only.
- **Pass bar:** results published as Observed, Modeled or Blocked. Abort on any access leak, budget breach or sustained backlog. **No 1M/10M claim without Observed evidence.**

### Tribe 93 — Audit: cells, placement and scale-out readiness · CS-193–198 + CS-155
- **Pockets:**
  - CS-193 Resolve stable home-cell routes
  - CS-194 Assign new campuses to cells
  - CS-195 Replicate permitted cross-cell summaries
  - CS-196 Move one hot campus or entity partition
  - CS-197 Limit dependency fanout between cells
  - CS-198 Contain a failing cell
  - CS-155 Rehearse sharding a hot data pocket
  - Cards: `pockets/tribe-093.md`
- **Rule:** Design qualification and rehearsal on disposable data. **Cells are built only when a measured trigger fires** (> 70% sustained single-cell load, zone-reserve loss or a hot campus; AR p.47–49). A router decision never grants access.
- **Pass bar:** a written upgrade-trigger table and one rehearsed partition move with fencing.

### Tribe 94 — Audit: cost envelopes and unit economics · CS-223–228
- **Pockets:**
  - CS-223 Compute per-1000-feed opens
  - CS-224 Compute per-1000-watched-minutes
  - CS-225 Calculate human review capacity
  - CS-226 Check rate and quota budgets
  - CS-227 Stress reserve and N-minus-one economics
  - CS-228 Pause spend growth safely
  - Cards: `pockets/tribe-094.md`
- **Also:** re-run CS-178 (cost footguns). Moderation staffing formula (AR p.114, 121).
- **Pass bar:** a cost sheet reconciled to provider invoices, with hard caps proven to stop optional spend first.

## D. Readiness audits (Tribe 95–98)

### Tribe 95 — Audit: compliance (India first, then each market)
- **India checks:**
  - DPDP Act 2023 + Rules 2025: dated clock (core duties ≈ May 2027), purpose and retention ledger, notices, child = under 18 (D-03).
  - IT Rules (10 Feb 2026 amendments): 24 h / 7 d / 36 h / 2 h / 3 h clocks, grievance officer, 180-day preservation.
  - Track the SSMI threshold (50 lakh).
  - POCSO lead and fallback.
- **Other markets:** EU, UK, US and Australia rows apply only where launching (AR p.99–101).
- **Method:** Multi-clock grievance game day.
- **Pass bar:** a dated compliance register, reviewed by counsel. **Legal sign-off is a human step.** This guide does not claim compliance.

### Tribe 96 — Audit: app-store and age-assurance readiness
- **Checks:**
  - Apple §1.2 (UGC filtering, report, block, published contact), §4.3 for dating, in-app account deletion.
  - Google Play UGC, Social/Dating child-safety standards, Restrict Minor Access for dating, in-app + web deletion.
  - Age-state machine (AR p.101–102).
  - **Full pre-launch test list** (AR p.102) with fixture accounts.
  - Reviewer notes state there is no anonymous private chat.
- **Pass bar:** every listed test passes. Submission needs a founder approval sheet (human step).

### Tribe 97 — Audit: operations readiness and incident drills · CS-205–210
- **Pockets:**
  - CS-205 Observe user journey SLOs
  - CS-206 Detect and respond to cascading overload
  - CS-207 Record replica, queue and storage lag
  - CS-208 Monitor and staff review queues
  - CS-209 Communicate and recover an incident
  - CS-210 Conduct a learning review after incident
  - Cards: `pockets/tribe-097.md`
- **Also:** On-call rota (D-11). Drills (AR p.113–114): moderator misconfiguration, eligibility-provider outage, library-update regression with feature rollback, pre-publication queue overflow, Drive scope change.
- **Pass bar:** every drill observed, with paging to a named human, and SLO dashboards live.

### Tribe 98 — Audit: release candidate, rollback and containment rehearsal
- **Checks:**
  - Release evidence packet (PB p.27).
  - Re-run CS-199–204 on the real candidate.
  - Rollback, containment and handoff rehearsal (PB p.28): flag disable, cohort pause, provider deactivation, queue isolation.
  - Measure when routes, API and realtime observe the mitigation. Old mobile clients still work after revert.
- **Pass bar:** smallest-mitigation-first works within target. The release packet is complete for the exact candidate.

## E. Launch and handoff (Tribe 99–100)

### Tribe 99 — Audit: controlled launch observation
- **Scope:** Only after a founder approval sheet names the cohort (e.g. one campus from D-04), the features, the window and the rollback owner.
- **Checks:**
  - Synthetic smoke tests, then an observation window.
  - Holds (AR p.28): no new campus without a named verification and moderator owner; hold if the urgent backlog is past target or students can't predict scope.
  - Campus Pilot gates (AR p.24–25).
  - Primary outcome measured (WVS-MCA, AR p.21).
- **Pass bar:** an approved observation window closed with an issue log. Each feature's status is recorded (Released / Pilot / Paused).

### Tribe 100 — Audit: owner handoff and next capacity tier · CS-235–240
- **Pockets:**
  - CS-235 Record proposed vs proven decisions
  - CS-236 Approve a technically risky migration
  - CS-237 Deliver verified cross-pocket integration
  - CS-238 Read a clean owner operations packet
  - CS-239 Reconcile open risk and backlog
  - CS-240 Exercise the owner handoff drill
  - Cards: `pockets/tribe-100.md`
- **Also:** Durable handoff contents (PB p.21):
  - source map, setup, config names, fixture provenance, data dictionary, provider account owners, alert thresholds, backup/restore, incident contacts, next smallest task
  - **a second engineer reproduces one social action and one release/incident task**
- **Pass bar:** everything is recoverable without this chat. The next capacity decision is written down.
