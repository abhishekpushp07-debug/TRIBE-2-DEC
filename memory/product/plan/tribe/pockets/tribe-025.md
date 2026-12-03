# Tribe 25 — Twelve Tribes I

Source phase(s): **H** · Pockets: **3** · Supplemental prompts: EP-06, EP-07

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-013 · List twelve tribe identities

`Phase H · Twelve-tribe registry · Read and view · PB p.54–55 · AR p.148–149` · Status: **Planned**

- **Outcome:** Expose stable Tribe 01 through Tribe 12 IDs and configurable local labels, rules and season metadata.
- **Build scope:** Map tribes, college_tribe_versions, user_tribe_versions and authority college_id + effective_epoch to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to tribe.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: tribes, college_tribe_versions, user_tribe_versions. Ownership key: college_id + effective_epoch.
- **Race to handle:** A theme or future name update ships to only some app versions.
- **Done when (real path):** All clients refer to the same IDs and unknown presentation fields have usable defaults.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure bounded delivery by campus cohort, never global synchronous fanout with the applicable limit: 300 ms active assignment reads. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms active assignment reads. Measure bounded delivery by campus cohort, never global synchronous fanout. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for twelve-tribe registry. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned tribe.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-014 · Assign a college to a tribe

`Phase H · Twelve-tribe registry · Authoritative write · PB p.56–57 · AR p.150–151` · Status: **Planned**

- **Outcome:** Write one effective college-to-tribe assignment after authorized review and schedule future activity eligibility.
- **Build scope:** Map tribes, college_tribe_versions, user_tribe_versions and authority college_id + effective_epoch to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to tribe.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: tribes, college_tribe_versions, user_tribe_versions. Ownership key: college_id + effective_epoch.
- **Race to handle:** Two assignments overlap the same effective interval.
- **Done when (real path):** The data constraint or fenced transaction rejects the conflicting overlap and retains a complete audit.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure bounded delivery by campus cohort, never global synchronous fanout with the applicable limit: 300 ms active assignment reads. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms active assignment reads. Measure bounded delivery by campus cohort, never global synchronous fanout. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for twelve-tribe registry. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned tribe.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-015 · Resolve user tribe membership

`Phase H · Twelve-tribe registry · Read and view · PB p.58–59 · AR p.152–153` · Status: **Planned**

- **Outcome:** Derive the account's official tribe from its verified home college at the relevant effective time.
- **Build scope:** Map tribes, college_tribe_versions, user_tribe_versions and authority college_id + effective_epoch to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to tribe.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: tribes, college_tribe_versions, user_tribe_versions. Ownership key: college_id + effective_epoch.
- **Race to handle:** A stale profile projection disagrees with the current home college after transfer.
- **Done when (real path):** The authorization path returns the current assignment and never upgrades permissions from a stale projection.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure bounded delivery by campus cohort, never global synchronous fanout with the applicable limit: 300 ms active assignment reads. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms active assignment reads. Measure bounded delivery by campus cohort, never global synchronous fanout. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for twelve-tribe registry. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned tribe.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
