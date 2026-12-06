# Tribe 38 — Clubs and events II

Source phase(s): **K** · Pockets: **3** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-124 · Cancel or promote waitlist spot

`Phase K · Campus clubs and events · Authoritative write · PB p.280–281 · AR p.374–375` · Status: **Planned**

- **Outcome:** Reallocate a canceled position without leaking attendee identities and gate independent confirmation obligations.
- **Build scope:** Map clubs, events, registrations, club_roles and authority college_id plus event_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to campus_event.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: clubs, events, registrations, club_roles. Ownership key: college_id plus event_id.
- **Race to handle:** An old waitlist job grants a seat after an organizer closes registration.
- **Done when (real path):** The event phase fences further promotions and no hidden external announcement occurs.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure rsvp inflight, check-ins and aggregate publication with the applicable limit: p95 event details 400 ms. Bounded RSVP queue. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 event details 400 ms. Bounded RSVP queue. Measure rsvp inflight, check-ins and aggregate publication. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus clubs and events. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned campus_event.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-125 · Read discoverable campus events

`Phase K · Campus clubs and events · Read and view · PB p.282–283 · AR p.376–377` · Status: **Planned**

- **Outcome:** Query date, time, audience and verified organization with bounded keyset and occurrence rules.
- **Build scope:** Map clubs, events, registrations, club_roles and authority college_id plus event_id to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to campus_event.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: clubs, events, registrations, club_roles. Ownership key: college_id plus event_id.
- **Race to handle:** A club event limits visibility to verified members and is still in a public results cache.
- **Done when (real path):** Current scope controls cards, location surfaces and calendar export access.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure rsvp inflight, check-ins and aggregate publication with the applicable limit: p95 event details 400 ms. Bounded RSVP queue. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 event details 400 ms. Bounded RSVP queue. Measure rsvp inflight, check-ins and aggregate publication. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus clubs and events. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned campus_event.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-126 · Finish campus event and attendance report

`Phase K · Campus clubs and events · Asynchronous worker · PB p.284–285 · AR p.378–379` · Status: **Planned**

- **Outcome:** Create exportable group-level metrics under cohort suppression, purpose eligibility and max retention.
- **Build scope:** Map clubs, events, registrations, club_roles and authority college_id plus event_id to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to campus_event.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: clubs, events, registrations, club_roles. Ownership key: college_id plus event_id.
- **Race to handle:** A very small private event would reveal who attended by a breakdown.
- **Done when (real path):** The export suppresses the small cell and stores no new public membership linkage.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure rsvp inflight, check-ins and aggregate publication with the applicable limit: p95 event details 400 ms. Bounded RSVP queue. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 event details 400 ms. Bounded RSVP queue. Measure rsvp inflight, check-ins and aggregate publication. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus clubs and events. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned campus_event.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
