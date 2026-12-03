# Tribe 48 — Social graph II

Source phase(s): **N** · Pockets: **3** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-034 · Unfollow a relationship

`Phase N · Graph and relationships · Authoritative write · PB p.97–98 · AR p.191–192` · Status: **Planned**

- **Outcome:** End the edge under monotonic relation version and remove read rights that depended on it.
- **Build scope:** Map follow_edges, follow_requests, blocks and authority source_account_id and target_account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to graph.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: follow_edges, follow_requests, blocks. Ownership key: source_account_id and target_account_id.
- **Race to handle:** A materialized timeline still holds posts readable only by followers.
- **Done when (real path):** Hydration drops those posts before returning protected content and new grant issuance is denied.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure count queries and prolific actors independently with the applicable limit: 300 ms read. Privacy invalidation immediate at authoritative check. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms read. Privacy invalidation immediate at authoritative check. Measure count queries and prolific actors independently. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for graph and relationships. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned graph.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-035 · Read follower or following list

`Phase N · Graph and relationships · Read and view · PB p.99–100 · AR p.193–194` · Status: **Planned**

- **Outcome:** Apply list-specific privacy and deterministic cursor bounds before enrichment with profile fields.
- **Build scope:** Map follow_edges, follow_requests, blocks and authority source_account_id and target_account_id to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to graph.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: follow_edges, follow_requests, blocks. Ownership key: source_account_id and target_account_id.
- **Race to handle:** A high-degree page produces changing counts during pagination.
- **Done when (real path):** No private follower is revealed and the documented moving-list pagination behavior is observed.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure count queries and prolific actors independently with the applicable limit: 300 ms read. Privacy invalidation immediate at authoritative check. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms read. Privacy invalidation immediate at authoritative check. Measure count queries and prolific actors independently. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for graph and relationships. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned graph.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-036 · Rebuild relationship counts

`Phase N · Graph and relationships · Asynchronous worker · PB p.101–102 · AR p.195–196` · Status: **Planned**

- **Outcome:** Calculate approximate display counters from authoritative edges and protect against replay and stale versions.
- **Build scope:** Map follow_edges, follow_requests, blocks and authority source_account_id and target_account_id to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to graph.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: follow_edges, follow_requests, blocks. Ownership key: source_account_id and target_account_id.
- **Race to handle:** Recent changes arrive during an online backfill of millions of edges.
- **Done when (real path):** Backfill and stream converge with reported lag and exact edge state survives a counter rollback.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure count queries and prolific actors independently with the applicable limit: 300 ms read. Privacy invalidation immediate at authoritative check. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms read. Privacy invalidation immediate at authoritative check. Measure count queries and prolific actors independently. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for graph and relationships. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned graph.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
