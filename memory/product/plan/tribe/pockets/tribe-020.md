# Tribe 20 — Reporting and review II

Source phase(s): **F** · Pockets: **3** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-136 · Read reviewer case evidence

`Phase F · Content reporting and review · Read and view · PB p.304–305 · AR p.398–399` · Status: **Planned**

- **Outcome:** Authorize by role, purpose, assignment and scope. Return only needed evidence and track sensitive reads.
- **Build scope:** Map reports, case_versions, decision_log, staff_assignments and authority case_id plus subject locality to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to moderation.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: reports, case_versions, decision_log, staff_assignments. Ownership key: case_id plus subject locality.
- **Race to handle:** A tribe reviewer accesses a case from a different college and knows its stable ID.
- **Done when (real path):** Evidence stays inaccessible, the need-to-know audit records appropriate reason and user content is not leaked.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure case arrivals by severity and staff minutes with the applicable limit: p95 report receipt 400 ms, separate human deadlines. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 report receipt 400 ms, separate human deadlines. Measure case arrivals by severity and staff minutes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for content reporting and review. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned moderation.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-137 · Appeal a moderation decision

`Phase F · Content reporting and review · Authoritative write · PB p.306–307 · AR p.400–401` · Status: **Planned**

- **Outcome:** Create a bounded appeal with independent review, case lock, deadlines and sanitized user status.
- **Build scope:** Map reports, case_versions, decision_log, staff_assignments and authority case_id plus subject locality to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to moderation.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: reports, case_versions, decision_log, staff_assignments. Ownership key: case_id plus subject locality.
- **Race to handle:** The appeal window closes while a user retries submitting from a disconnected device.
- **Done when (real path):** A coherent scoped status and timestamp policy decide acceptance without reopening protected content.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure case arrivals by severity and staff minutes with the applicable limit: p95 report receipt 400 ms, separate human deadlines. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 report receipt 400 ms, separate human deadlines. Measure case arrivals by severity and staff minutes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for content reporting and review. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned moderation.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-138 · Handle approved emergency or legal action

`Phase F · Content reporting and review · Restriction and lifecycle · PB p.308–309 · AR p.402–403` · Status: **Planned**

- **Outcome:** Use categorized authorized instructions, verified clocks, restricted evidence, approved notices and prompt actionable steps.
- **Build scope:** Map reports, case_versions, decision_log, staff_assignments and authority case_id plus subject locality to the actual codebase. Persist the governing state or deletion watermark first. Revoke fresh access at the service boundary and queue authorized invalidation and reconstruction. Audit exceptional decisions and restrict case evidence. Add to moderation.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: reports, case_versions, decision_log, staff_assignments. Ownership key: case_id plus subject locality.
- **Race to handle:** One timezone or channel outage delays a case near its applicable deadline.
- **Done when (real path):** A dedicated policy timer and escalation fail over, with legal scope and actual timestamps independently verifiable.
- **Proof under load:** Run delayed event, stale token, CDN or projection access, and recovery after restriction. Separate fresh denial from completion of downstream removal. Measure case arrivals by severity and staff minutes with the applicable limit: p95 report receipt 400 ms, separate human deadlines. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 report receipt 400 ms, separate human deadlines. Measure case arrivals by severity and staff minutes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for content reporting and review. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned moderation.* event family when applicable. Preserve neighboring feed, data and auth callers. Prove restoration or undo only where policy and retention authorize it. A release rollback cannot automatically reopen a restricted item. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
