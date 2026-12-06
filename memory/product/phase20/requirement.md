# Tribe 20 — Reporting and review II

- **Phase version:** phase-20
- **Overall goal:**
  - Staff see **only the evidence they need**, for a stated purpose, inside their scope, and every sensitive read is audited.
  - A member who was acted on gets a **statement of reasons** and can **appeal once**. A different reviewer decides the appeal, and the member sees only a sanitized status.
  - Court and government instructions arrive through a **verified legal channel**, never a school email or a member report (DR SF20). They run on a 3 h clock with a watcher that survives failure and escalates before the deadline.
- **Pocket cards:** `plan/tribe/pockets/tribe-020.md` (CS-136, CS-137, CS-138).
- **Owns:** `backend/modules/safety/`, `mobile/src/features/safety/`. Storage holds are used only through T16's public functions.
- **Starts from:** T19-C1 Released (`152d85c`), plus 19w (`3ad3ac9`, `c9cc688`).
- **Decisions:** D-11, D-16 (no AI), D-72, D-86 (the Tribe 20 choices).
- **Pockets, one commit each, in order:** H1 → H2 → P1 → P2a → P2b → P3a → P3b, then the T20-C1 cut, then 20w.

## Functional requirements

### H1 · Housekeeping
- REQ-156 [always] The system shall list the 9 T19 operations under `uses` in mobile `api-use.json`, with `contract check` giving `[]`.
- REQ-157 [always] The system shall offer `hide_profile` to `moderator` as well as `lead` in the server vocab. `unhide_profile` stays lead-only (REQ-142; restrictive actions must be fast inside the 2 h clock). Clients pick this up from the vocab without a code change.

### H2 · Recovering a stuck migration (D-77 gap)
- REQ-158 [event] When an operator runs `python -m modules.platform_schema.ops recover <migration_id> --operator --reason`, the system shall move a migration stuck at `running` back to a resumable state, and only when its run lease has expired. It writes one audited, IDs-only row. The migration then resumes from its checkpoint.
- REQ-159 [unwanted] If the lease is live or the migration is not at `running`, then the system shall refuse and change nothing.

### P1 · Read reviewer case evidence (CS-136)
- REQ-160 [always] The system shall decide every staff read with one pure function, `safety.access.decide(staff, case, purpose)`. It takes:
  - **role:** `moderator`, `lead`, plus the `legal` capability;
  - **purpose:** `review`, `appeal_review` or `legal`;
  - **assignment:** the live claim;
  - **scope:** `platform`, `campus:<id>` or `tribe:<id>`, matched against the case's `locality`.
  - Every refusal is the canonical 404, even when the caller knows the stable case ID.
- REQ-161 [event] When a claimant reads a case, the system shall return categories, counts, clocks, the subject snapshot and a **note count**, but not the note text.
- REQ-162 [event] When the claimant asks for evidence (`POST /api/v1/safety/cases/{case_id}/evidence` with a `purpose`), the system shall return the reporters' note text and write one access row: staff, case, purpose, the evidence kinds returned, and the time. IDs and kinds only.
- REQ-163 [event] When a restrictive action applies, the system shall store an evidence snapshot on the decision: the fields that were shared beyond Owner, the avatar asset and revision, and the reason.
  - It places a T16 hold, reason `case_evidence`, on that avatar revision until the appeal window closes + 30 days. After that the hold expires and normal disposition resumes.
- REQ-164 [always] The system shall re-check access live at every use: claim, grant, scope and purpose. A cached answer, an old read grant or a lagging read never reveals evidence.
- REQ-165 [event] When the Expo console shows a case, the system shall show a "Show reporter notes" button that makes the purpose-coded evidence read. The notes are held in memory only.

### P2a · Appeals, backend (CS-137)
- REQ-166 [event] When a member asks for their notices (`GET /api/v1/safety/notices/mine`), the system shall list every applied restrictive decision about them: action, the reason label, the date, the appeal window end and the appeal status.
  - It never shows a reporter, a report count or any note.
- REQ-167 [event] When the subject appeals (`POST /api/v1/safety/appeals` with decision_id, a statement of 0–1,000 characters and an Idempotency-Key), within **14 days** of the decision by the server's clock, the system shall create one appeal case in lane `A` with a 7-day clock. The original case stays locked against new actions on that decision (interpreted: the window and the clock were chosen by E3).
- REQ-168 [unwanted] If the window has closed by the server's `received_at`, then the system shall answer `409 appeal_window_closed`. Client time is ignored.
  - A retry with the Idempotency-Key of an appeal that was already accepted returns that appeal, even after the window closes.
- REQ-169 [unwanted] If an appeal already exists for that decision, or the caller is not the subject, then the system shall answer the existing appeal (for the subject) or the canonical 404 (for anyone else).
- REQ-170 [always] The system shall never let the original decider, or any staff member who acted on the original case, claim or decide its appeal.
- REQ-171 [event] When the appeal reviewer decides `uphold` or `reverse` (with a reason, `expected_rev`, and the intent-first crash-safe pattern from P3a-R1), the system shall apply it once:
  - **reverse of `hide_profile`:** unhide, subject to the T19 precedence rules;
  - **reverse of `clear_fields`:** restore the snapshot values only if the profile has not changed since. Otherwise it only records the reversal;
  - **reverse of `remove_avatar`:** record the reversal only, because a revoked revision is never revived (T16). The member may upload again.
  - The appeal status becomes `upheld` or `reversed`.
- REQ-172 [unwanted] If a reversal would undo a restriction under a legal instruction or a legal hold, then the system shall refuse it with `409 restricted_by_policy` and keep the appeal open for a lead.
- REQ-173 [always] The system shall show the subject only the appeal statuses Submitted, In review, Upheld and Reversed, with dates.

### P2b · Appeals, Expo
- REQ-174 [event] When a member opens Profile → Account notices, the system shall list their notices with action, reason, date and the appeal window. Each notice has an Appeal form (statement with a counter) and the appeal status.
  - When the member has an active restriction, their own Profile shows an inline notice linking there.
- REQ-175 [event] When staff claim from lane `A`, the system shall show the appeal case page: the original decision, the evidence snapshot, the appellant's statement, and Uphold or Reverse with a reason and a confirm step.
  - Every 409 has its own message, and the reason is kept.

### P3a · Emergency and legal action, backend (CS-138)
- REQ-176 [event] When a lead with the `legal` capability records an instruction through `python -m modules.safety.ops legal intake`, the system shall create a lane `L` case with:
  - **instruction details:** the authority kind (`court` or `government`), a reference, the authority's actual `received_at` in UTC, the verification method code and the verifier, and the instruction (`restrict`, `remove_avatar` or `preserve`);
  - **the subject's handle;**
  - **`due_at` = `received_at` + 3 h.**
  - Every intake is audited, and the reference is stored only in the legal case.
- REQ-177 [always] The system shall refuse legal intake from members, from member reports and from any non-legal staff. A member-selected `legal_order` category stays impossible.
- REQ-178 [always] The system shall run a deadline watcher under its own lease that escalates each L and S0 case at 50% and at 80% of its clock. Each escalation is one scrubbed alarm, an ops status line and a console banner.
  - A second watcher takes over within 60 s if the first dies. An escalation is never repeated after failover.
- REQ-179 [event] When a legal instruction is applied:
  - `restrict` sets `moderation_hidden` with a legal basis;
  - `preserve` places T16 holds on the subject's assets and keeps their safety records;
  - `remove_avatar` revokes the avatar.
  - Fresh access is refused at once, and the record keeps fresh denial and completed downstream removal apart.
- REQ-180 [always] The system shall let only a lead with the `legal` capability and the `legal` purpose read legal case evidence.
  - No appeal, rollback or unhide can lift a legal restriction while the instruction stands. Only a recorded `legal release` by a legal lead can.
- REQ-181 [always] The system shall store and compare every clock in UTC and show it in IST on the console, unaffected by the device or server timezone.

### P3b · Emergency and legal action, Expo
- REQ-182 [event] When staff open a lane `L` case, the system shall show the instruction, the authority kind, the actual received time and the countdown, plus the 50% and 80% escalation banners.
  - The available instruction actions appear only for legal leads.
- REQ-183 [always] The system shall show a top banner on the console queues while any L or S0 case is past 80% of its clock.

### Boundaries
- REQ-184 [always] The system shall change only:
  - `safety`;
  - the schema ops in H2;
  - T16 holds, through public functions;
  - the profile public functions already used by actions;
  - Expo safety, Profile rows and the notice banner;
  - tests, docs and registries.
- REQ-185 [always] The system shall leave sign-in, profiles, block, mute, deletion, storage, events and the T19 report and triage behaviour unchanged, apart from what this list documents.

## Quality requirements
```
Q-1 Tag: Speed.ReportReceipt (regression)
    Scale: p95 ms for POST /api/v1/reports, warm
    Meter: as in T19 Q-1
    Must: 400
    Plan: 150
Q-2 Tag: Privacy.EvidenceAccess
    Scale: content returned to a wrong-scope, unclaimed, wrong-purpose or revoked reader
    Meter: cold, warm, page boundary and stale-grant probes, 200 each
    Must: 0
    Plan: 0
Q-3 Tag: Audit.SensitiveReads
    Scale: evidence reads with no access row
    Meter: every evidence read in the suite
    Must: 0
    Plan: 0
Q-4 Tag: Correctness.Appeals
    Scale: extra appeals, or wrong window decisions, under identical, mismatched and overlapping retries and retries across the window close
    Meter: 200 rounds
    Must: 0
    Plan: 0
Q-5 Tag: Fairness.IndependentReview
    Scale: appeals claimed or decided by the original decider or by anyone who acted on the case
    Meter: 200 attempts
    Must: 0
    Plan: 0
Q-6 Tag: Reliability.LegalTimer
    Scale: 50% and 80% escalations fired within 60 s, with one watcher killed at random
    Meter: 20 synthetic L cases on short test clocks
    Must: 100%, with 0 duplicates
    Plan: 100%
Q-7 Tag: Safety.NoReopen
    Scale: legal restrictions lifted by an appeal, unhide, rollback or replay
    Meter: every path
    Must: 0
    Plan: 0
Q-8 Tag: Privacy.SubjectView
    Scale: reporter IDs, handles, notes or counts in notices or appeals
    Meter: scan
    Must: 0
    Plan: 0
```
