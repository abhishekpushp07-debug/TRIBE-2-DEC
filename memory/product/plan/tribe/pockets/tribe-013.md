# Tribe 13 — Outbox and durable delivery I

Source phase(s): **E/U** · Pockets: **3** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-163 · Write state and an outbox event atomically

`Phase E · Outbox, jobs and event delivery · Authoritative write · PB p.359–360 · AR p.453–454` · Status: **Planned**

- **Outcome:** In a single database transaction record state and minimal immutable event with source revision.
- **Build scope:** Map event_outbox, consumer_receipts, job_leases, retry_state and authority aggregate_id and job_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to worker.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: event_outbox, consumer_receipts, job_leases, retry_state. Ownership key: aggregate_id and job_id.
- **Race to handle:** State write succeeds while message broker is unreachable.
- **Done when (real path):** Producer returns based on committed state, outbox remains pending and relay recovers without an event being lost.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure events/sec times subscribers, attempts and deferred bytes with the applicable limit: bounded age and DLQ. Target p95 outbox lag under 5 s. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: bounded age and DLQ. Target p95 outbox lag under 5 s. Measure events/sec times subscribers, attempts and deferred bytes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for outbox, jobs and event delivery. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned worker.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-164 · Deliver idempotently to a consumer

`Phase U · Outbox, jobs and event delivery · Asynchronous worker · PB p.361–362 · AR p.455–456` · Status: **Planned**

- **Outcome:** Record independent consumer effect and receipt under one ordering/duplicate contract for its destination.
- **Build scope:** Map event_outbox, consumer_receipts, job_leases, retry_state and authority aggregate_id and job_id to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to worker.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: event_outbox, consumer_receipts, job_leases, retry_state. Ownership key: aggregate_id and job_id.
- **Race to handle:** A process crashes after applying an effect but before broker acknowledgment.
- **Done when (real path):** Replay has no extra durable effect, and attempts reflect actual status rather than broker delivery count.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure events/sec times subscribers, attempts and deferred bytes with the applicable limit: bounded age and DLQ. Target p95 outbox lag under 5 s. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: bounded age and DLQ. Target p95 outbox lag under 5 s. Measure events/sec times subscribers, attempts and deferred bytes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for outbox, jobs and event delivery. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned worker.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-165 · Lease and fence a background task

`Phase U · Outbox, jobs and event delivery · Asynchronous worker · PB p.363–364 · AR p.457–458` · Status: **Planned**

- **Outcome:** Claim with bounded concurrent leases, heartbeat and attempt-specific output under durable task identity.
- **Build scope:** Map event_outbox, consumer_receipts, job_leases, retry_state and authority aggregate_id and job_id to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to worker.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: event_outbox, consumer_receipts, job_leases, retry_state. Ownership key: aggregate_id and job_id.
- **Race to handle:** A lease ages out while an old worker continues processing and a new one completes.
- **Done when (real path):** Only the live attempt may publish and other output staging is cleaned promptly or reconciled.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure events/sec times subscribers, attempts and deferred bytes with the applicable limit: bounded age and DLQ. Target p95 outbox lag under 5 s. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: bounded age and DLQ. Target p95 outbox lag under 5 s. Measure events/sec times subscribers, attempts and deferred bytes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for outbox, jobs and event delivery. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned worker.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
