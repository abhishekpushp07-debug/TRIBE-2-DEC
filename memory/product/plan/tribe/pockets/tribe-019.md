# Tribe 19 — Reporting and review I

Source phase(s): **F** · Pockets: **3** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-133 · Accept a safety report

`Phase F · Content reporting and review · Authoritative write · PB p.298–299 · AR p.392–393` · Status: **Planned**

- **Outcome:** Create a scoped receipt for an eligible reporter and keep serious confidential reports independent from popularity signals.
- **Build scope:** Map reports, case_versions, decision_log, staff_assignments and authority case_id plus subject locality to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to moderation.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: reports, case_versions, decision_log, staff_assignments. Ownership key: case_id plus subject locality.
- **Race to handle:** A retry reports the same subject while the target becomes invisible to the reporter.
- **Done when (real path):** The permitted reporting flow accepts without revealing target existence to unprivileged clients or duplicating cases.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure case arrivals by severity and staff minutes with the applicable limit: p95 report receipt 400 ms, separate human deadlines. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 report receipt 400 ms, separate human deadlines. Measure case arrivals by severity and staff minutes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for content reporting and review. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned moderation.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-134 · Triage reports by severity and SLA

`Phase F · Content reporting and review · Asynchronous worker · PB p.300–301 · AR p.394–395` · Status: **Planned**

- **Outcome:** Assign case urgency and legal/escalation timer according to evidence policy and protect reserved priority lanes.
- **Build scope:** Map reports, case_versions, decision_log, staff_assignments and authority case_id plus subject locality to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to moderation.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: reports, case_versions, decision_log, staff_assignments. Ownership key: case_id plus subject locality.
- **Race to handle:** A coordinated set of low-priority reports floods the queue.
- **Done when (real path):** Severe cases retain staff capacity, duplicates group safely, and no automated vote becomes a verdict.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure case arrivals by severity and staff minutes with the applicable limit: p95 report receipt 400 ms, separate human deadlines. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 report receipt 400 ms, separate human deadlines. Measure case arrivals by severity and staff minutes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for content reporting and review. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned moderation.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-135 · Apply moderation action

`Phase F · Content reporting and review · Authoritative write · PB p.302–303 · AR p.396–397` · Status: **Planned**

- **Outcome:** Commit one versioned authorized action with explanation and cascade to eligible read surfaces.
- **Build scope:** Map reports, case_versions, decision_log, staff_assignments and authority case_id plus subject locality to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to moderation.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: reports, case_versions, decision_log, staff_assignments. Ownership key: case_id plus subject locality.
- **Race to handle:** A moderator and author both edit the criticized post while a legal restriction is active.
- **Done when (real path):** Policy precedence preserves restrictions, audit contains independent actions, and new grants use effective state.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure case arrivals by severity and staff minutes with the applicable limit: p95 report receipt 400 ms, separate human deadlines. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 report receipt 400 ms, separate human deadlines. Measure case arrivals by severity and staff minutes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for content reporting and review. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned moderation.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
