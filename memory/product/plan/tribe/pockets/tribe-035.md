# Tribe 35 — Pages and club roles I

Source phase(s): **K** · Pockets: **3** · Supplemental prompts: EP-15

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-025 · Create a college page

`Phase K · Pages and club roles · Authoritative write · PB p.78–79 · AR p.172–173` · Status: **Planned**

- **Outcome:** Create a named page owned by an authorized person or club, with campus affiliation and policy evidence separate from verification badges.
- **Build scope:** Map pages, page_roles, role_invites, page_audit and authority page_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to page.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: pages, page_roles, role_invites, page_audit. Ownership key: page_id.
- **Race to handle:** Two similarly named club accounts request the same namespace.
- **Done when (real path):** A uniqueness decision is clear and older users are not impersonated or silently redirected.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure one role transaction per administrative action with the applicable limit: 300 ms authorization. Search indexing async. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms authorization. Search indexing async. Measure one role transaction per administrative action. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for pages and club roles. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned page.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-026 · Invite a page administrator

`Phase K · Pages and club roles · Authoritative write · PB p.80–81 · AR p.174–175` · Status: **Planned**

- **Outcome:** Create one expiring scoped invitation with explicit editor or admin permissions.
- **Build scope:** Map pages, page_roles, role_invites, page_audit and authority page_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to page.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: pages, page_roles, role_invites, page_audit. Ownership key: page_id.
- **Race to handle:** An invitation URL is forwarded to someone outside the requested identity.
- **Done when (real path):** The title can be seen only where intended and acceptance is denied to the wrong account.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure one role transaction per administrative action with the applicable limit: 300 ms authorization. Search indexing async. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms authorization. Search indexing async. Measure one role transaction per administrative action. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for pages and club roles. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned page.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-027 · Transfer page ownership

`Phase K · Pages and club roles · Authoritative write · PB p.82–83 · AR p.176–177` · Status: **Planned**

- **Outcome:** Confirm an accepted successor, update canonical role ownership in one transaction, and audit actor and reason.
- **Build scope:** Map pages, page_roles, role_invites, page_audit and authority page_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to page.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: pages, page_roles, role_invites, page_audit. Ownership key: page_id.
- **Race to handle:** The old owner withdraws during the transfer or tries to publish afterward.
- **Done when (real path):** One owner remains under the chosen membership policy and stale scopes cannot alter page content.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure one role transaction per administrative action with the applicable limit: 300 ms authorization. Search indexing async. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms authorization. Search indexing async. Measure one role transaction per administrative action. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for pages and club roles. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned page.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
