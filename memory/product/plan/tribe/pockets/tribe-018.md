# Tribe 18 — Profiles and privacy II

Source phase(s): **F** · Pockets: **3** · Supplemental prompts: EP-26

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-022 · Block a user across the system

`Phase F · Profiles and privacy · Authoritative write · PB p.72–73 · AR p.166–167` · Status: **Planned**

- **Outcome:** Commit a bilateral visibility exclusion response and a durable invalidation event for feed, notifications, chat and dating.
- **Build scope:** Map profiles, profile_audiences, blocks, visibility_epochs and authority account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to profile.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: profiles, profile_audiences, blocks, visibility_epochs. Ownership key: account_id.
- **Race to handle:** Existing recommendations, conversation subscriptions and an outbound notification all race with the block.
- **Done when (real path):** New reads and sends fail closed per the session contract while cleanup and projection convergence are measurable.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure revision-gated projection updates independent of raw credentials with the applicable limit: 300 ms profile cards; 500 ms public card p95. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms profile cards; 500 ms public card p95. Measure revision-gated projection updates independent of raw credentials. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for profiles and privacy. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned profile.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-023 · Mute a person or topic

`Phase F · Profiles and privacy · Authoritative write · PB p.74–75 · AR p.168–169` · Status: **Planned**

- **Outcome:** Apply viewer-only filtering with explicit scope and duration, without notifying the target of a private choice.
- **Build scope:** Map profiles, profile_audiences, blocks, visibility_epochs and authority account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to profile.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: profiles, profile_audiences, blocks, visibility_epochs. Ownership key: account_id.
- **Race to handle:** An old feed cursor still contains muted content and a scheduled expiry runs again.
- **Done when (real path):** The final response filters muted candidates and repeated expiry cannot unexpectedly reapply the preference.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure revision-gated projection updates independent of raw credentials with the applicable limit: 300 ms profile cards; 500 ms public card p95. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms profile cards; 500 ms public card p95. Measure revision-gated projection updates independent of raw credentials. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for profiles and privacy. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned profile.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-024 · Close and erase an account

`Phase F · Profiles and privacy · Restriction and lifecycle · PB p.76–77 · AR p.170–171` · Status: **Planned**

- **Outcome:** Enter an auditable staged deletion workflow across sessions, derivatives, caches, provider links and necessary legal holds.
- **Build scope:** Map profiles, profile_audiences, blocks, visibility_epochs and authority account_id to the actual codebase. Persist the governing state or deletion watermark first. Revoke fresh access at the service boundary and queue authorized invalidation and reconstruction. Audit exceptional decisions and restrict case evidence. Add to profile.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: profiles, profile_audiences, blocks, visibility_epochs. Ownership key: account_id.
- **Race to handle:** A delayed canonical event and a restored replica both contain data predating deletion.
- **Done when (real path):** A deletion watermark prevents resurrection and case evidence distinguishes retained restricted records and purged data.
- **Proof under load:** Run delayed event, stale token, CDN or projection access, and recovery after restriction. Separate fresh denial from completion of downstream removal. Measure revision-gated projection updates independent of raw credentials with the applicable limit: 300 ms profile cards; 500 ms public card p95. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms profile cards; 500 ms public card p95. Measure revision-gated projection updates independent of raw credentials. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for profiles and privacy. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned profile.* event family when applicable. Preserve neighboring feed, data and auth callers. Prove restoration or undo only where policy and retention authorize it. A release rollback cannot automatically reopen a restricted item. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
