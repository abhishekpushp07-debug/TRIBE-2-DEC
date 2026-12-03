# Tribe 39 — Tribe resources I: intake, scan, review

Source phase(s): **L** · Pockets: **3** · Supplemental prompts: EP-16

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-091 · Submit a moderated resource

`Phase L · Tribe resource submissions · Authoritative write · PB p.213–214 · AR p.307–308` · Status: **Planned**

- **Outcome:** Create a private revision with contributor provenance, license declaration, audience and security state.
- **Build scope:** Map resource_revisions, review_assignments, moderation_decisions and authority resource_id plus tribe_scope to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to resource.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: resource_revisions, review_assignments, moderation_decisions. Ownership key: resource_id plus tribe_scope.
- **Race to handle:** A contributor updates the file while a moderator opens the earlier submission.
- **Done when (real path):** The case binds one content digest and older approval cannot apply to replacement bytes.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure human review minutes plus object bytes per revision with the applicable limit: p95 read 400 ms. Review SLO separately by queue. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 read 400 ms. Review SLO separately by queue. Measure human review minutes plus object bytes per revision. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for tribe resource submissions. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned resource.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-092 · Scan and classify a resource

`Phase L · Tribe resource submissions · Asynchronous worker · PB p.215–216 · AR p.309–310` · Status: **Planned**

- **Outcome:** Verify file, limits, derivative safety and rights/checklist status before a tribe member can vote.
- **Build scope:** Map resource_revisions, review_assignments, moderation_decisions and authority resource_id plus tribe_scope to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to resource.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: resource_revisions, review_assignments, moderation_decisions. Ownership key: resource_id plus tribe_scope.
- **Race to handle:** A scanner succeeds after the user retracts a job or replaces the upload.
- **Done when (real path):** The scanner output cannot advance the wrong version, and unapproved files get no public grant.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure human review minutes plus object bytes per revision with the applicable limit: p95 read 400 ms. Review SLO separately by queue. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 read 400 ms. Review SLO separately by queue. Measure human review minutes plus object bytes per revision. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for tribe resource submissions. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned resource.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-093 · Assign tribe community review

`Phase L · Tribe resource submissions · Authoritative write · PB p.217–218 · AR p.311–312` · Status: **Planned**

- **Outcome:** Choose authorized reviewers with conflict rules, bounded queues and actionable escalation.
- **Build scope:** Map resource_revisions, review_assignments, moderation_decisions and authority resource_id plus tribe_scope to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to resource.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: resource_revisions, review_assignments, moderation_decisions. Ownership key: resource_id plus tribe_scope.
- **Race to handle:** The uploader is also a popular tribe admin connected to assigned reviewers.
- **Done when (real path):** Conflict rules apply to assignment and overrides leave reviewed evidence with separation of duties.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure human review minutes plus object bytes per revision with the applicable limit: p95 read 400 ms. Review SLO separately by queue. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 read 400 ms. Review SLO separately by queue. Measure human review minutes plus object bytes per revision. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for tribe resource submissions. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned resource.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
