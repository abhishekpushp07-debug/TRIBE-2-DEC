# Tribe 17 — Profiles and privacy I

Source phase(s): **F** · Pockets: **3** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-019 · Set profile audience

`Phase F · Profiles and privacy · Authoritative write · PB p.66–67 · AR p.160–161` · Status: **Planned**

- **Outcome:** Accept an explicit audience version for each sensitive field and derive authorized cards from the policy.
- **Build scope:** Map profiles, profile_audiences, blocks, visibility_epochs and authority account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to profile.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: profiles, profile_audiences, blocks, visibility_epochs. Ownership key: account_id.
- **Race to handle:** A user changes visibility while an older app holds a cached public card.
- **Done when (real path):** New requests cannot retrieve newly hidden fields and stale projections cannot mint fresh permission.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure revision-gated projection updates independent of raw credentials with the applicable limit: 300 ms profile cards; 500 ms public card p95. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms profile cards; 500 ms public card p95. Measure revision-gated projection updates independent of raw credentials. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for profiles and privacy. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned profile.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-020 · Render public student card

`Phase F · Profiles and privacy · Read and view · PB p.68–69 · AR p.162–163` · Status: **Planned**

- **Outcome:** Return only approved public profile fields with audience-aware cache behavior and localized presentation.
- **Build scope:** Map profiles, profile_audiences, blocks, visibility_epochs and authority account_id to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to profile.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: profiles, profile_audiences, blocks, visibility_epochs. Ownership key: account_id.
- **Race to handle:** The client asks for a muted user's card indirectly from a search result.
- **Done when (real path):** Visibility matches canonical policy and no extra metadata leaks in unavailable responses.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure revision-gated projection updates independent of raw credentials with the applicable limit: 300 ms profile cards; 500 ms public card p95. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms profile cards; 500 ms public card p95. Measure revision-gated projection updates independent of raw credentials. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for profiles and privacy. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned profile.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-021 · Set avatar or profile media

`Phase F · Profiles and privacy · Authoritative write · PB p.70–71 · AR p.164–165` · Status: **Planned**

- **Outcome:** Attach a scanned ready image of appropriate size through the media contract and swap references atomically.
- **Build scope:** Map profiles, profile_audiences, blocks, visibility_epochs and authority account_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to profile.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: profiles, profile_audiences, blocks, visibility_epochs. Ownership key: account_id.
- **Race to handle:** Image validation fails after the member submits the change.
- **Done when (real path):** The prior avatar remains readable and no invalid variant becomes public.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure revision-gated projection updates independent of raw credentials with the applicable limit: 300 ms profile cards; 500 ms public card p95. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms profile cards; 500 ms public card p95. Measure revision-gated projection updates independent of raw credentials. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for profiles and privacy. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned profile.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
