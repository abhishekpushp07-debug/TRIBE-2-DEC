# Tribe 26 — Twelve Tribes II

Source phase(s): **H** · Pockets: **3** · Supplemental prompts: EP-08

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-016 · Approve a tribe exception

`Phase H · Twelve-tribe registry · Authoritative write · PB p.60–61 · AR p.154–155` · Status: **Planned**

- **Outcome:** Require explicit authorized approval and reason for any future individual override. Keep the initial launch inheritance policy versioned.
- **Build scope:** Map tribes, college_tribe_versions, user_tribe_versions and authority college_id + effective_epoch to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to tribe.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: tribes, college_tribe_versions, user_tribe_versions. Ownership key: college_id + effective_epoch.
- **Race to handle:** An operator changes display membership without providing a valid exception authority.
- **Done when (real path):** Display and access remain consistent under the active product policy, and the attempted change is traceable.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure bounded delivery by campus cohort, never global synchronous fanout with the applicable limit: 300 ms active assignment reads. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms active assignment reads. Measure bounded delivery by campus cohort, never global synchronous fanout. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for twelve-tribe registry. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned tribe.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-017 · Move a college between tribes

`Phase H · Twelve-tribe registry · Authoritative write · PB p.62–63 · AR p.156–157` · Status: **Planned**

- **Outcome:** Stage a reversible next-season assignment with versioned access rules and a clear historical-content policy.
- **Build scope:** Map tribes, college_tribe_versions, user_tribe_versions and authority college_id + effective_epoch to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to tribe.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: tribes, college_tribe_versions, user_tribe_versions. Ownership key: college_id + effective_epoch.
- **Race to handle:** Millions of old feed materializations still refer to the previous tribe.
- **Done when (real path):** Reads enforce active audience rules, historical artifacts keep their defined meaning, and asynchronous rebuilds converge.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure bounded delivery by campus cohort, never global synchronous fanout with the applicable limit: 300 ms active assignment reads. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms active assignment reads. Measure bounded delivery by campus cohort, never global synchronous fanout. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for twelve-tribe registry. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned tribe.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-018 · Read a tribe roster safely

`Phase H · Twelve-tribe registry · Read and view · PB p.64–65 · AR p.158–159` · Status: **Planned**

- **Outcome:** Expose only member-visible roster attributes and permitted aggregates. Avoid revealing hidden enrollment and private contact details.
- **Build scope:** Map tribes, college_tribe_versions, user_tribe_versions and authority college_id + effective_epoch to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to tribe.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: tribes, college_tribe_versions, user_tribe_versions. Ownership key: college_id + effective_epoch.
- **Race to handle:** A viewer narrows many profile filters to infer a suppressed small cohort.
- **Done when (real path):** Counts and members stay within disclosure limits and private status is neither directly returned nor inferable by obvious queries.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure bounded delivery by campus cohort, never global synchronous fanout with the applicable limit: 300 ms active assignment reads. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: 300 ms active assignment reads. Measure bounded delivery by campus cohort, never global synchronous fanout. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for twelve-tribe registry. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned tribe.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
