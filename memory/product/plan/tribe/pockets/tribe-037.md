# Tribe 37 — Clubs and events I

Source phase(s): **K** · Pockets: **3** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-121 · Register a campus club

`Phase K · Campus clubs and events · Authoritative write · PB p.274–275 · AR p.368–369` · Status: **Planned**

- **Outcome:** Create a stable club organization with verified owners, reviewed campus boundary and clearly limited representative privileges.
- **Build scope:** Map clubs, events, registrations, club_roles and authority college_id plus event_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to campus_event.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: clubs, events, registrations, club_roles. Ownership key: college_id plus event_id.
- **Race to handle:** A dissolved club name is reused by an unrelated student group.
- **Done when (real path):** The new group receives distinct provenance and old events, members and claims stay under their terms.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure rsvp inflight, check-ins and aggregate publication with the applicable limit: p95 event details 400 ms. Bounded RSVP queue. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 event details 400 ms. Bounded RSVP queue. Measure rsvp inflight, check-ins and aggregate publication. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus clubs and events. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned campus_event.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-122 · Schedule a campus event

`Phase K · Campus clubs and events · Authoritative write · PB p.276–277 · AR p.370–371` · Status: **Planned**

- **Outcome:** Capture start/end, time zone, organizer permissions and audience. Support low-data preview.
- **Build scope:** Map clubs, events, registrations, club_roles and authority college_id plus event_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to campus_event.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: clubs, events, registrations, club_roles. Ownership key: college_id plus event_id.
- **Race to handle:** The organizer moves an event across midnight after reminders are scheduled.
- **Done when (real path):** Versioned reminders point to the current schedule and stale dispatch is canceled or marked superseded.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure rsvp inflight, check-ins and aggregate publication with the applicable limit: p95 event details 400 ms. Bounded RSVP queue. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 event details 400 ms. Bounded RSVP queue. Measure rsvp inflight, check-ins and aggregate publication. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus clubs and events. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned campus_event.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-123 · RSVP under a capacity limit

`Phase K · Campus clubs and events · Authoritative write · PB p.278–279 · AR p.372–373` · Status: **Planned**

- **Outcome:** Provide a deterministic waitlist or confirmed seat through an atomic capacity decision.
- **Build scope:** Map clubs, events, registrations, club_roles and authority college_id plus event_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to campus_event.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: clubs, events, registrations, club_roles. Ownership key: college_id plus event_id.
- **Race to handle:** Two users request the final unclaimed seat while a retry occurs.
- **Done when (real path):** At most the allowed number of confirmed seats exists and retries preserve each user's result.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure rsvp inflight, check-ins and aggregate publication with the applicable limit: p95 event details 400 ms. Bounded RSVP queue. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 event details 400 ms. Bounded RSVP queue. Measure rsvp inflight, check-ins and aggregate publication. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for campus clubs and events. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned campus_event.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
