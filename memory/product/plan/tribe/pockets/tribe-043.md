# Tribe 43 — Notifications I: preferences and inbox

Source phase(s): **U** · Pockets: **3** · Supplemental prompts: EP-36

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-115 · Set notification preferences

`Phase U · Notifications and user settings · Authoritative write · PB p.261–262 · AR p.355–356` · Status: **Planned**

- **Outcome:** Store explicit topic, quiet schedule and sensitive-preview choice in owner-scoped preferences.
- **Build scope:** Map notification_inbox, preferences, device_endpoints, send_receipts and authority recipient_account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to notification.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: notification_inbox, preferences, device_endpoints, send_receipts. Ownership key: recipient_account_id.
- **Race to handle:** User silences a campus topic while planned push campaigns are queued.
- **Done when (real path):** Worker rechecks current policy and no unnecessary queued message is delivered under the old preference.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure notifications and provider calls per allowed event, inbox authoritative with the applicable limit: p95 inbox 400 ms. Push delay separately. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 inbox 400 ms. Push delay separately. Measure notifications and provider calls per allowed event, inbox authoritative. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for notifications and user settings. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned notification.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-116 · Materialize an inbox event

`Phase U · Notifications and user settings · Asynchronous worker · PB p.263–264 · AR p.357–358` · Status: **Planned**

- **Outcome:** Deduplicate producer events by recipient, intent and version with old actor visibility checks before rendering.
- **Build scope:** Map notification_inbox, preferences, device_endpoints, send_receipts and authority recipient_account_id to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to notification.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: notification_inbox, preferences, device_endpoints, send_receipts. Ownership key: recipient_account_id.
- **Race to handle:** Comments are removed after event production but before push delivery.
- **Done when (real path):** The provider transport gets no restricted payload and reopens only an available or appropriately generic screen.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure notifications and provider calls per allowed event, inbox authoritative with the applicable limit: p95 inbox 400 ms. Push delay separately. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 inbox 400 ms. Push delay separately. Measure notifications and provider calls per allowed event, inbox authoritative. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for notifications and user settings. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned notification.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-117 · Read inbox and mark events

`Phase U · Notifications and user settings · Read and view · PB p.265–266 · AR p.359–360` · Status: **Planned**

- **Outcome:** Return ordered inbox pages and allow idempotent read or dismiss operations using actor-owned state.
- **Build scope:** Map notification_inbox, preferences, device_endpoints, send_receipts and authority recipient_account_id to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to notification.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: notification_inbox, preferences, device_endpoints, send_receipts. Ownership key: recipient_account_id.
- **Race to handle:** An old client cannot interpret a new notification template.
- **Done when (real path):** Fallback renders a useful generic element without disclosing protected details or mutating permissions.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure notifications and provider calls per allowed event, inbox authoritative with the applicable limit: p95 inbox 400 ms. Push delay separately. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 inbox 400 ms. Push delay separately. Measure notifications and provider calls per allowed event, inbox authoritative. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for notifications and user settings. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned notification.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
