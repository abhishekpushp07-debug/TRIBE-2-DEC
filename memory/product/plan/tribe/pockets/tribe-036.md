# Tribe 36 — Pages and club roles II

Source phase(s): **K** · Pockets: **3** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-028 · Publish as page

`Phase K · Pages and club roles · Authoritative write · PB p.84–85 · AR p.178–179` · Status: **Planned**

- **Outcome:** Create a post with both the visible page author and strictly internal human actor provenance.
- **Build scope:** Map pages, page_roles, role_invites, page_audit and authority page_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to page.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: pages, page_roles, role_invites, page_audit. Ownership key: page_id.
- **Race to handle:** An editor is removed while a scheduled post is pending.
- **Done when (real path):** Publication rechecks current authority and records one final allowed result or cancellation.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure one role transaction per administrative action with the applicable limit: 300 ms authorization. Search indexing async. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms authorization. Search indexing async. Measure one role transaction per administrative action. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for pages and club roles. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned page.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-029 · View public club page

`Phase K · Pages and club roles · Read and view · PB p.86–87 · AR p.180–181` · Status: **Planned**

- **Outcome:** Return authorized posts, public events and declared club information with a bounded timeline cursor.
- **Build scope:** Map pages, page_roles, role_invites, page_audit and authority page_id to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to page.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: pages, page_roles, role_invites, page_audit. Ownership key: page_id.
- **Race to handle:** The page is temporarily restricted after the CDN snapshots its cover image.
- **Done when (real path):** New metadata and media grants reflect restriction within desired policy bounds while rollback leaves previous users intact.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure one role transaction per administrative action with the applicable limit: 300 ms authorization. Search indexing async. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms authorization. Search indexing async. Measure one role transaction per administrative action. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for pages and club roles. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned page.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-030 · Investigate page impersonation

`Phase K · Pages and club roles · Restriction and lifecycle · PB p.88–89 · AR p.182–183` · Status: **Planned**

- **Outcome:** Open a moderator case, shield high-risk user-visible routes when required and restore through audited review.
- **Build scope:** Map pages, page_roles, role_invites, page_audit and authority page_id to the actual codebase. Persist the governing state or deletion watermark first. Revoke fresh access at the service boundary and queue authorized invalidation and reconstruction. Audit exceptional decisions and restrict case evidence. Add to page.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: pages, page_roles, role_invites, page_audit. Ownership key: page_id.
- **Race to handle:** Appeal and ownership claim conflict with an active safety action.
- **Done when (real path):** Policy precedence prevents automatic visibility and case history remains reviewable with limited roles.
- **Proof under load:** Run delayed event, stale token, CDN or projection access, and recovery after restriction. Separate fresh denial from completion of downstream removal. Measure one role transaction per administrative action with the applicable limit: 300 ms authorization. Search indexing async. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms authorization. Search indexing async. Measure one role transaction per administrative action. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for pages and club roles. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned page.* event family when applicable. Preserve neighboring feed, data and auth callers. Prove restoration or undo only where policy and retention authorize it. A release rollback cannot automatically reopen a restricted item. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
