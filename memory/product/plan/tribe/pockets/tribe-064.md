# Tribe 64 — Google Drive II: link, disconnect, erasure

Source phase(s): **T** · Pockets: **3** · Supplemental prompts: EP-34

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-088 · Open an original-permission link

`Phase T · Resource drive and file import · Read and view · PB p.206–207 · AR p.300–301` · Status: **Planned**

- **Outcome:** Present the provider link as an external object with independent access, audience and action confirmation.
- **Build scope:** Map drive_connections, source_refs, import_intents, asset_snapshots and authority account_id plus selected object to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to drive.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: drive_connections, source_refs, import_intents, asset_snapshots. Ownership key: account_id plus selected object.
- **Race to handle:** The owner later removes provider permission while a social card still exists.
- **Done when (real path):** The app does not proxy around Drive permission and unavailable source behavior is correctly labeled.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure file import bytes, source rate limit and revoke backlog with the applicable limit: metadata p95 400 ms outside provider wait. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: metadata p95 400 ms outside provider wait. Measure file import bytes, source rate limit and revoke backlog. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for resource drive and file import. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned drive.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-089 · Disconnect Drive consent

`Phase T · Resource drive and file import · Authoritative write · PB p.208–209 · AR p.302–303` · Status: **Planned**

- **Outcome:** Revoke future token use and jobs, reconcile the provider where supported and explain previously approved snapshots separately.
- **Build scope:** Map drive_connections, source_refs, import_intents, asset_snapshots and authority account_id plus selected object to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to drive.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: drive_connections, source_refs, import_intents, asset_snapshots. Ownership key: account_id plus selected object.
- **Race to handle:** A callback completes after disconnect while an import worker is running.
- **Done when (real path):** Revocation version wins, no newly exported copy becomes usable and account settings show completion state.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure file import bytes, source rate limit and revoke backlog with the applicable limit: metadata p95 400 ms outside provider wait. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: metadata p95 400 ms outside provider wait. Measure file import bytes, source rate limit and revoke backlog. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for resource drive and file import. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned drive.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-090 · Resolve provider removal or user erasure

`Phase T · Resource drive and file import · Restriction and lifecycle · PB p.210–211 · AR p.304–305` · Status: **Planned**

- **Outcome:** Track object-level evidence where imported content should be withdrawn or retained under distinct authorization.
- **Build scope:** Map drive_connections, source_refs, import_intents, asset_snapshots and authority account_id plus selected object to the actual codebase. Persist the governing state or deletion watermark first. Revoke fresh access at the service boundary and queue authorized invalidation and reconstruction. Audit exceptional decisions and restrict case evidence. Add to drive.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: drive_connections, source_refs, import_intents, asset_snapshots. Ownership key: account_id plus selected object.
- **Race to handle:** A user deletes selected source bytes after another moderator approves a separate social snapshot.
- **Done when (real path):** Ownership, publication license and deletion policy determine explicit outcomes without secret shape leaking.
- **Proof under load:** Run delayed event, stale token, CDN or projection access, and recovery after restriction. Separate fresh denial from completion of downstream removal. Measure file import bytes, source rate limit and revoke backlog with the applicable limit: metadata p95 400 ms outside provider wait. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: metadata p95 400 ms outside provider wait. Measure file import bytes, source rate limit and revoke backlog. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for resource drive and file import. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned drive.* event family when applicable. Preserve neighboring feed, data and auth callers. Prove restoration or undo only where policy and retention authorize it. A release rollback cannot automatically reopen a restricted item. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
