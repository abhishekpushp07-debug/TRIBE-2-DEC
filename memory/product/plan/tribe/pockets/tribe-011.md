# Tribe 11 — API protocol I

Source phase(s): **E** · Pockets: **3** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-157 · Create idempotent mutation protocol

`Phase E · API gateway and clients · Authoritative write · PB p.347–348 · AR p.441–442` · Status: **Planned**

- **Outcome:** Normalize authenticated request fingerprint and key scope, return durable receipt or conflict consistently.
- **Build scope:** Map request_idempotency, api_contracts, edge_route_policy and authority tenant, endpoint and intent to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to api.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: request_idempotency, api_contracts, edge_route_policy. Ownership key: tenant, endpoint and intent.
- **Race to handle:** Client retries with same key and different parameters after timeout.
- **Done when (real path):** The gateway and service preserve original intent state and send an explicit conflict without duplicate side effects.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure original RPS, retry amplification and dependency calls with the applicable limit: p95 ordinary metadata 350 ms. Adaptive quota. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 ordinary metadata 350 ms. Adaptive quota. Measure original RPS, retry amplification and dependency calls. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for api gateway and clients. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned api.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-158 · Load consistent paginated collections

`Phase E · API gateway and clients · Read and view · PB p.349–350 · AR p.443–444` · Status: **Planned**

- **Outcome:** Use a bounded cursor with version, filter, expiry and suitable ordering fields, validated by actor eligibility.
- **Build scope:** Map request_idempotency, api_contracts, edge_route_policy and authority tenant, endpoint and intent to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to api.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: request_idempotency, api_contracts, edge_route_policy. Ownership key: tenant, endpoint and intent.
- **Race to handle:** The result set changes during repeated page requests from two app versions.
- **Done when (real path):** Defined pagination mode guarantees scope and stated duplicate behavior. Malicious cursor shape never widens results.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure original RPS, retry amplification and dependency calls with the applicable limit: p95 ordinary metadata 350 ms. Adaptive quota. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 ordinary metadata 350 ms. Adaptive quota. Measure original RPS, retry amplification and dependency calls. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for api gateway and clients. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned api.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-159 · Apply gateway caller budgets

`Phase E · API gateway and clients · Read and view · PB p.351–352 · AR p.445–446` · Status: **Planned**

- **Outcome:** Enforce payload, request and deadline limits by public or protected route, preserve priority service lanes.
- **Build scope:** Map request_idempotency, api_contracts, edge_route_policy and authority tenant, endpoint and intent to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to api.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: request_idempotency, api_contracts, edge_route_policy. Ownership key: tenant, endpoint and intent.
- **Race to handle:** A popular read endpoint saturates DB pool while mutations continue.
- **Done when (real path):** Load shedding happens before unbounded queues and account and moderation controls keep priority funding.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure original RPS, retry amplification and dependency calls with the applicable limit: p95 ordinary metadata 350 ms. Adaptive quota. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 ordinary metadata 350 ms. Adaptive quota. Measure original RPS, retry amplification and dependency calls. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for api gateway and clients. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned api.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
