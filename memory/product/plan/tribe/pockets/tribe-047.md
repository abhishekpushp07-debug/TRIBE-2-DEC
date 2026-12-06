# Tribe 47 — Social graph I

Source phase(s): **N** · Pockets: **3** · Supplemental prompts: EP-21

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-031 · Follow a public profile

`Phase N · Graph and relationships · Authoritative write · PB p.91–92 · AR p.185–186` · Status: **Planned**

- **Outcome:** Insert an idempotent directed edge after a block and account visibility check, and emit one versioned graph change.
- **Build scope:** Map follow_edges, follow_requests, blocks and authority source_account_id and target_account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to graph.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: follow_edges, follow_requests, blocks. Ownership key: source_account_id and target_account_id.
- **Race to handle:** Retry with same key while a cleanup consumer processes duplicate delivery.
- **Done when (real path):** One active edge and one notification effect exist, and aggregate rebuilds converge.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure count queries and prolific actors independently with the applicable limit: 300 ms read. Privacy invalidation immediate at authoritative check. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms read. Privacy invalidation immediate at authoritative check. Measure count queries and prolific actors independently. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for graph and relationships. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned graph.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-032 · Request access to private profile

`Phase N · Graph and relationships · Authoritative write · PB p.93–94 · AR p.187–188` · Status: **Planned**

- **Outcome:** Create one pending follow request visible to the owner under the current privacy setting.
- **Build scope:** Map follow_edges, follow_requests, blocks and authority source_account_id and target_account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to graph.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: follow_edges, follow_requests, blocks. Ownership key: source_account_id and target_account_id.
- **Race to handle:** The owner changes profile public while the request is subject to a block.
- **Done when (real path):** The authoritative order decides the outcome and the request cannot circumvent a block.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure count queries and prolific actors independently with the applicable limit: 300 ms read. Privacy invalidation immediate at authoritative check. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms read. Privacy invalidation immediate at authoritative check. Measure count queries and prolific actors independently. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for graph and relationships. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned graph.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-033 · Accept or decline follow requests

`Phase N · Graph and relationships · Authoritative write · PB p.95–96 · AR p.189–190` · Status: **Planned**

- **Outcome:** Atomically consume a request under the current relationship policy. Preserve a stable idempotent acknowledgment.
- **Build scope:** Map follow_edges, follow_requests, blocks and authority source_account_id and target_account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to graph.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: follow_edges, follow_requests, blocks. Ownership key: source_account_id and target_account_id.
- **Race to handle:** One device approves while another device declines the same request.
- **Done when (real path):** Exactly one decision wins and reconciling notifications agree with canonical state.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure count queries and prolific actors independently with the applicable limit: 300 ms read. Privacy invalidation immediate at authoritative check. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms read. Privacy invalidation immediate at authoritative check. Measure count queries and prolific actors independently. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for graph and relationships. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned graph.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
