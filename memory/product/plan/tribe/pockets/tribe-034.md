# Tribe 34 — Comments and voting II

Source phase(s): **K** · Pockets: **3** · Supplemental prompts: EP-14

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-046 · Cast or change a vote

`Phase K · Comments and voting · Authoritative write · PB p.121–122 · AR p.215–216` · Status: **Planned**

- **Outcome:** Maintain one active voter-target state and append one metric-safe event per real change.
- **Build scope:** Map comments, comment_revisions, votes, counters and authority post_id plus comment_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to discussion.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: comments, comment_revisions, votes, counters. Ownership key: post_id plus comment_id.
- **Race to handle:** A user toggles upvote and withdraw in parallel across devices.
- **Done when (real path):** Latest accepted version drives the vote. The aggregate projection settles to the authoritative deltas.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure bounded depth, cursor and per-viewer vote batch with the applicable limit: 400 ms first page. Confirmed votes p95 400 ms. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 400 ms first page. Confirmed votes p95 400 ms. Measure bounded depth, cursor and per-viewer vote batch. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for comments and voting. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned discussion.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-047 · Remove and restore a comment

`Phase K · Comments and voting · Authoritative write · PB p.123–124 · AR p.217–218` · Status: **Planned**

- **Outcome:** Soft-hide by control decision, record policy reason and keep trusted audit data separate.
- **Build scope:** Map comments, comment_revisions, votes, counters and authority post_id plus comment_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to discussion.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: comments, comment_revisions, votes, counters. Ownership key: post_id plus comment_id.
- **Race to handle:** Moderator restoration overlaps a higher-priority abuse or legal hold.
- **Done when (real path):** The higher-priority safety state wins and public visibility stays revoked until eligible review.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure bounded depth, cursor and per-viewer vote batch with the applicable limit: 400 ms first page. Confirmed votes p95 400 ms. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 400 ms first page. Confirmed votes p95 400 ms. Measure bounded depth, cursor and per-viewer vote batch. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for comments and voting. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned discussion.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-048 · Reconcile reaction aggregates

`Phase K · Comments and voting · Asynchronous worker · PB p.125–126 · AR p.219–220` · Status: **Planned**

- **Outcome:** Compute counts against canonical individual rows using bounded target partitions or incremental deltas.
- **Build scope:** Map comments, comment_revisions, votes, counters and authority post_id plus comment_id to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to discussion.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: comments, comment_revisions, votes, counters. Ownership key: post_id plus comment_id.
- **Race to handle:** A viral event creates skew and retry processing repeats old deltas.
- **Done when (real path):** Displayed counts stay within declared staleness while repair recovers exact underlying state without one hot global write.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure bounded depth, cursor and per-viewer vote batch with the applicable limit: 400 ms first page. Confirmed votes p95 400 ms. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 400 ms first page. Confirmed votes p95 400 ms. Measure bounded depth, cursor and per-viewer vote batch. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for comments and voting. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned discussion.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
