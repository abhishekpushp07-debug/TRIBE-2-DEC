# Tribe 44 — Notifications II: push and incident pause

Source phase(s): **U** · Pockets: **3** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-118 · Deliver privacy-preserving push

`Phase U · Notifications and user settings · Asynchronous worker · PB p.267–268 · AR p.361–362` · Status: **Planned**

- **Outcome:** Send minimal routing metadata or safe user-approved preview through registered provider endpoints.
- **Build scope:** Map notification_inbox, preferences, device_endpoints, send_receipts and authority recipient_account_id to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to notification.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: notification_inbox, preferences, device_endpoints, send_receipts. Ownership key: recipient_account_id.
- **Race to handle:** Provider delivers messages out of order and OS locks the screen.
- **Done when (real path):** The inbox reconstructs authoritative sequence and preview shows only approved information under lock.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure notifications and provider calls per allowed event, inbox authoritative with the applicable limit: p95 inbox 400 ms. Push delay separately. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 inbox 400 ms. Push delay separately. Measure notifications and provider calls per allowed event, inbox authoritative. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for notifications and user settings. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned notification.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-119 · Rotate and remove push tokens

`Phase U · Notifications and user settings · Authoritative write · PB p.269–270 · AR p.363–364` · Status: **Planned**

- **Outcome:** Replace device registration and expire prior tokens exact to account and device identity.
- **Build scope:** Map notification_inbox, preferences, device_endpoints, send_receipts and authority recipient_account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to notification.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: notification_inbox, preferences, device_endpoints, send_receipts. Ownership key: recipient_account_id.
- **Race to handle:** A device is reused between accounts with a delayed provider response for old token.
- **Done when (real path):** The new user is never attached to former-account push traffic. Old send errors reconcile with correct ownership.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure notifications and provider calls per allowed event, inbox authoritative with the applicable limit: p95 inbox 400 ms. Push delay separately. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 inbox 400 ms. Push delay separately. Measure notifications and provider calls per allowed event, inbox authoritative. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for notifications and user settings. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned notification.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-120 · Pause campaigns during an incident

`Phase U · Notifications and user settings · Restriction and lifecycle · PB p.271–272 · AR p.365–366` · Status: **Planned**

- **Outcome:** Disable one category, campus or rollout without blocking account/security notifications.
- **Build scope:** Map notification_inbox, preferences, device_endpoints, send_receipts and authority recipient_account_id to the actual codebase. Persist the governing state or deletion watermark first. Revoke fresh access at the service boundary and queue authorized invalidation and reconstruction. Audit exceptional decisions and restrict case evidence. Add to notification.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: notification_inbox, preferences, device_endpoints, send_receipts. Ownership key: recipient_account_id.
- **Race to handle:** A viral loop produces retrying invitations as moderation alerts also spike.
- **Done when (real path):** Essential notification lanes retain capacity and campaign restart follows audited scope and demand.
- **Proof under load:** Run delayed event, stale token, CDN or projection access, and recovery after restriction. Separate fresh denial from completion of downstream removal. Measure notifications and provider calls per allowed event, inbox authoritative with the applicable limit: p95 inbox 400 ms. Push delay separately. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 inbox 400 ms. Push delay separately. Measure notifications and provider calls per allowed event, inbox authoritative. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for notifications and user settings. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned notification.* event family when applicable. Preserve neighboring feed, data and auth callers. Prove restoration or undo only where policy and retention authorize it. A release rollback cannot automatically reopen a restricted item. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
