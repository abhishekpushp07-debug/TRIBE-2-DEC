# Tribe 54 — Photos I

Source phase(s): **P** · Pockets: **3** · Supplemental prompts: EP-27

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-061 · Reserve private photo ingestion

`Phase P · Photo ingestion and delivery · Authoritative write · PB p.152–153 · AR p.246–247` · Status: **Planned**

- **Outcome:** Issue a bounded short-lived upload intent bound to owner, media type and purpose. Keep uploaded bytes private until finalization.
- **Build scope:** Map upload_intents, media_versions, derivative_manifest and authority media_id in uploader cell to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to media.photo.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: upload_intents, media_versions, derivative_manifest. Ownership key: media_id in uploader cell.
- **Race to handle:** A retry reuses the upload token with a different byte object after finalization.
- **Done when (real path):** The committed version stays pinned, replacement is isolated and extra ingress is reconciled.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure decoded pixels, derivative count and cache misses with the applicable limit: p95 intent 350 ms. Measure upload separately. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 intent 350 ms. Measure upload separately. Measure decoded pixels, derivative count and cache misses. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for photo ingestion and delivery. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned media.photo.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-062 · Check and normalize an image

`Phase P · Photo ingestion and delivery · Asynchronous worker · PB p.154–155 · AR p.248–249` · Status: **Planned**

- **Outcome:** Validate detected type and bounded decode, remove disallowed embedded metadata and create orientation-correct variants.
- **Build scope:** Map upload_intents, media_versions, derivative_manifest and authority media_id in uploader cell to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to media.photo.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: upload_intents, media_versions, derivative_manifest. Ownership key: media_id in uploader cell.
- **Race to handle:** An apparently small image expands far past the decoded pixel budget.
- **Done when (real path):** The process terminates within the declared containment, and original bytes never appear in the CDN.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure decoded pixels, derivative count and cache misses with the applicable limit: p95 intent 350 ms. Measure upload separately. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 intent 350 ms. Measure upload separately. Measure decoded pixels, derivative count and cache misses. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for photo ingestion and delivery. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned media.photo.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-063 · Build and distribute picture variants

`Phase P · Photo ingestion and delivery · Asynchronous worker · PB p.156–157 · AR p.250–251` · Status: **Planned**

- **Outcome:** Create explicit small, standard and high-quality derivatives with original-compatible color and alpha policy.
- **Build scope:** Map upload_intents, media_versions, derivative_manifest and authority media_id in uploader cell to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to media.photo.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: upload_intents, media_versions, derivative_manifest. Ownership key: media_id in uploader cell.
- **Race to handle:** A derivative upload partially succeeds and processing retries after a lease changes.
- **Done when (real path):** Only a complete validated manifest becomes active, without duplicate media versions or broken pointers.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure decoded pixels, derivative count and cache misses with the applicable limit: p95 intent 350 ms. Measure upload separately. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 intent 350 ms. Measure upload separately. Measure decoded pixels, derivative count and cache misses. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for photo ingestion and delivery. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned media.photo.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
