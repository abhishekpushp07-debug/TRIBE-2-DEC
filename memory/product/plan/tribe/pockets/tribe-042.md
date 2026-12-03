# Tribe 42 — Search and directories II

Source phase(s): **U** · Pockets: **3** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-058 · Reindex content online

`Phase U · Search and directories · Asynchronous worker · PB p.145–146 · AR p.239–240` · Status: **Planned**

- **Outcome:** Create a second index from a checkpointed backfill and fenced event replay. Flip a versioned alias after parity.
- **Build scope:** Map search_aliases, index_outbox, index_checkpoints and authority document_id plus scope to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to search.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: search_aliases, index_outbox, index_checkpoints. Ownership key: document_id plus scope.
- **Race to handle:** A deletion arrives between database snapshot and replay boundaries.
- **Done when (real path):** Updated alias excludes deleted content and can be reverted without writing protected older content back.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure bounded query terms, hit count and time per shard with the applicable limit: p95 450 ms searchable lists at announced load. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 450 ms searchable lists at announced load. Measure bounded query terms, hit count and time per shard. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for search and directories. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned search.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-059 · Save a private discovery query

`Phase U · Search and directories · Authoritative write · PB p.147–148 · AR p.241–242` · Status: **Planned**

- **Outcome:** Persist explicitly opted query settings and localizations under viewer custody.
- **Build scope:** Map search_aliases, index_outbox, index_checkpoints and authority document_id plus scope to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to search.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: search_aliases, index_outbox, index_checkpoints. Ownership key: document_id plus scope.
- **Race to handle:** A cached query appears on a shared device after logout.
- **Done when (real path):** Private query history remains isolated and the signed-out shell clears or scopes sensitive data.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure bounded query terms, hit count and time per shard with the applicable limit: p95 450 ms searchable lists at announced load. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 450 ms searchable lists at announced load. Measure bounded query terms, hit count and time per shard. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for search and directories. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned search.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-060 · Suppress stale search data

`Phase U · Search and directories · Restriction and lifecycle · PB p.149–150 · AR p.243–244` · Status: **Planned**

- **Outcome:** Track purge through primary index, cache and alias variants using monotonic deletion versions.
- **Build scope:** Map search_aliases, index_outbox, index_checkpoints and authority document_id plus scope to the actual codebase. Persist the governing state or deletion watermark first. Revoke fresh access at the service boundary and queue authorized invalidation and reconstruction. Audit exceptional decisions and restrict case evidence. Add to search.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: search_aliases, index_outbox, index_checkpoints. Ownership key: document_id plus scope.
- **Race to handle:** One external index shard rejects a delete temporarily.
- **Done when (real path):** Public output denies immediately, the missed shard queues repair and purge verification flags incomplete cleanup.
- **Proof under load:** Run delayed event, stale token, CDN or projection access, and recovery after restriction. Separate fresh denial from completion of downstream removal. Measure bounded query terms, hit count and time per shard with the applicable limit: p95 450 ms searchable lists at announced load. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 450 ms searchable lists at announced load. Measure bounded query terms, hit count and time per shard. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for search and directories. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned search.* event family when applicable. Preserve neighboring feed, data and auth callers. Prove restoration or undo only where policy and retention authorize it. A release rollback cannot automatically reopen a restricted item. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
