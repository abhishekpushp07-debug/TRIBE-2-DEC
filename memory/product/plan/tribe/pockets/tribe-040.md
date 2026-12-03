# Tribe 40 — Tribe resources II: decide, publish, withdraw

Source phase(s): **L** · Pockets: **3** · Supplemental prompts: EP-17, EP-18

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-094 · Approve or reject one exact revision

`Phase L · Tribe resource submissions · Authoritative write · PB p.219–220 · AR p.313–314` · Status: **Planned**

- **Outcome:** Record auditable votes or decisions under the launch threshold, define expiration and escalate ties.
- **Build scope:** Map resource_revisions, review_assignments, moderation_decisions and authority resource_id plus tribe_scope to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to resource.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: resource_revisions, review_assignments, moderation_decisions. Ownership key: resource_id plus tribe_scope.
- **Race to handle:** Two moderators approve obsolete and current versions around the same time.
- **Done when (real path):** Only the exact current approved digest can become eligible, with one final state and good appeals evidence.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure human review minutes plus object bytes per revision with the applicable limit: p95 read 400 ms. Review SLO separately by queue. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 read 400 ms. Review SLO separately by queue. Measure human review minutes plus object bytes per revision. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for tribe resource submissions. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned resource.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-095 · Publish the approved download

`Phase L · Tribe resource submissions · Read and view · PB p.221–222 · AR p.315–316` · Status: **Planned**

- **Outcome:** Check current revision, tribe policy, scan/grant eligibility and operator restriction before each new download grant.
- **Build scope:** Map resource_revisions, review_assignments, moderation_decisions and authority resource_id plus tribe_scope to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to resource.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: resource_revisions, review_assignments, moderation_decisions. Ownership key: resource_id plus tribe_scope.
- **Race to handle:** Approved content becomes rights-restricted while trending and cached.
- **Done when (real path):** No new restricted grant is issued, and old-cache/grant residual behavior meets documented bounds.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure human review minutes plus object bytes per revision with the applicable limit: p95 read 400 ms. Review SLO separately by queue. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 read 400 ms. Review SLO separately by queue. Measure human review minutes plus object bytes per revision. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for tribe resource submissions. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned resource.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-096 · Withdraw and appeal a decision

`Phase L · Tribe resource submissions · Restriction and lifecycle · PB p.223–224 · AR p.317–318` · Status: **Planned**

- **Outcome:** Revoke discoverability and grants, retain restricted appeal data with flexible timelines and audit disposition.
- **Build scope:** Map resource_revisions, review_assignments, moderation_decisions and authority resource_id plus tribe_scope to the actual codebase. Persist the governing state or deletion watermark first. Revoke fresh access at the service boundary and queue authorized invalidation and reconstruction. Audit exceptional decisions and restrict case evidence. Add to resource.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: resource_revisions, review_assignments, moderation_decisions. Ownership key: resource_id plus tribe_scope.
- **Race to handle:** The submitter appeals after a later filing triggers a stronger platform-level restraint.
- **Done when (real path):** The stronger restraint prevents automatic restoration and a decision can explain provenance without private exposure.
- **Proof under load:** Run delayed event, stale token, CDN or projection access, and recovery after restriction. Separate fresh denial from completion of downstream removal. Measure human review minutes plus object bytes per revision with the applicable limit: p95 read 400 ms. Review SLO separately by queue. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 read 400 ms. Review SLO separately by queue. Measure human review minutes plus object bytes per revision. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for tribe resource submissions. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned resource.* event family when applicable. Preserve neighboring feed, data and auth callers. Prove restoration or undo only where policy and retention authorize it. A release rollback cannot automatically reopen a restricted item. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
