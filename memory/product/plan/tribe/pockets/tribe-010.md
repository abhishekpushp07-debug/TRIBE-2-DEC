# Tribe 10 — Schema evolution discipline

Source phase(s): **E** · Pockets: **5** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-151 · Introduce a compatible column or table

`Phase E · Canonical data and schema evolution · Authoritative write · PB p.335–336 · AR p.429–430` · Status: **Planned**

- **Outcome:** Use an additive migration with explicit null/default semantics and observe lock budget before mixed versions write.
- **Build scope:** Map pg_catalog, migration_ledger, versioned_tables and authority module schema and entity key to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to schema.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: pg_catalog, migration_ledger, versioned_tables. Ownership key: module schema and entity key.
- **Race to handle:** An old API binary remains live while a new migration and current binary run.
- **Done when (real path):** Both versions serve existing flows, and the new feature remains disabled until schema and data checks pass.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure lock time, row scans, WAL and replication bytes with the applicable limit: no unplanned long lock. Online proof per migration. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: no unplanned long lock. Online proof per migration. Measure lock time, row scans, WAL and replication bytes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for canonical data and schema evolution. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned schema.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-152 · Backfill data safely in batches

`Phase E · Canonical data and schema evolution · Asynchronous worker · PB p.337–338 · AR p.431–432` · Status: **Planned**

- **Outcome:** Process stable key windows with checkpoints, conditional revisions and pause on lock, WAL or replica lag signals.
- **Build scope:** Map pg_catalog, migration_ledger, versioned_tables and authority module schema and entity key to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to schema.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: pg_catalog, migration_ledger, versioned_tables. Ownership key: module schema and entity key.
- **Race to handle:** An operator stops a long backfill and data changes while resuming.
- **Done when (real path):** Restart is idempotent. Live writes remain authoritative and old readers do not miss new data.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure lock time, row scans, WAL and replication bytes with the applicable limit: no unplanned long lock. Online proof per migration. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: no unplanned long lock. Online proof per migration. Measure lock time, row scans, WAL and replication bytes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for canonical data and schema evolution. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned schema.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-153 · Build a large online index

`Phase E · Canonical data and schema evolution · Asynchronous worker · PB p.339–340 · AR p.433–434` · Status: **Planned**

- **Outcome:** Measure selectivity, query shape and planned index access, execute approved concurrent technique and verify validity.
- **Build scope:** Map pg_catalog, migration_ledger, versioned_tables and authority module schema and entity key to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to schema.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: pg_catalog, migration_ledger, versioned_tables. Ownership key: module schema and entity key.
- **Race to handle:** Lock or executor cancel leaves invalid metadata or stale prepared statement behavior.
- **Done when (real path):** Traffic remains within SLO, cleanup is documented, and queries use intended plan only after verification.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure lock time, row scans, WAL and replication bytes with the applicable limit: no unplanned long lock. Online proof per migration. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: no unplanned long lock. Online proof per migration. Measure lock time, row scans, WAL and replication bytes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for canonical data and schema evolution. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned schema.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-154 · Verify a mixed-version persistence contract

`Phase E · Canonical data and schema evolution · Read and view · PB p.341–342 · AR p.435–436` · Status: **Planned**

- **Outcome:** Use differential reads and transaction fixtures across old/new deployments and restored data.
- **Build scope:** Map pg_catalog, migration_ledger, versioned_tables and authority module schema and entity key to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to schema.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: pg_catalog, migration_ledger, versioned_tables. Ownership key: module schema and entity key.
- **Race to handle:** Old app writes an enum value unknown to the newly introduced change.
- **Done when (real path):** Defined forward/back compatibility preserves data and avoids silently defaulting a restricted audience.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure lock time, row scans, WAL and replication bytes with the applicable limit: no unplanned long lock. Online proof per migration. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: no unplanned long lock. Online proof per migration. Measure lock time, row scans, WAL and replication bytes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for canonical data and schema evolution. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned schema.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-156 · Retire old schema safely

`Phase E · Canonical data and schema evolution · Restriction and lifecycle · PB p.345–346 · AR p.439–440` · Status: **Planned**

- **Outcome:** Require old-reader/writer zero-usage proof and archive or remove with tested preservation and retention plan.
- **Build scope:** Map pg_catalog, migration_ledger, versioned_tables and authority module schema and entity key to the actual codebase. Persist the governing state or deletion watermark first. Revoke fresh access at the service boundary and queue authorized invalidation and reconstruction. Audit exceptional decisions and restrict case evidence. Add to schema.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: pg_catalog, migration_ledger, versioned_tables. Ownership key: module schema and entity key.
- **Race to handle:** Unknown batch jobs still consume a deprecated event or column.
- **Done when (real path):** Approval stays blocked until evidence clears consumers and rollback options are understood.
- **Proof under load:** Run delayed event, stale token, CDN or projection access, and recovery after restriction. Separate fresh denial from completion of downstream removal. Measure lock time, row scans, WAL and replication bytes with the applicable limit: no unplanned long lock. Online proof per migration. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: no unplanned long lock. Online proof per migration. Measure lock time, row scans, WAL and replication bytes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for canonical data and schema evolution. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned schema.* event family when applicable. Preserve neighboring feed, data and auth callers. Prove restoration or undo only where policy and retention authorize it. A release rollback cannot automatically reopen a restricted item. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
