# Tribe 45 — Experiments and privacy-safe analytics

Source phase(s): **W** · Pockets: **6** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-211 · Register a campus-cluster experiment

`Phase W · Experiments and privacy-safe analytics · Authoritative write · PB p.457–458 · AR p.551–552` · Status: **Planned**

- **Outcome:** Describe hypothesis and guardrails, choose randomized unit and freeze eligibility before first exposure.
- **Build scope:** Map analytics_events, exposure_manifest, experiment_rules, consent_snapshots and authority experiment_id and randomized_unit to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to analytics.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: analytics_events, exposure_manifest, experiment_rules, consent_snapshots. Ownership key: experiment_id and randomized_unit.
- **Race to handle:** Students from one college share treatments socially, violating person-level independence.
- **Done when (real path):** Design uses a cluster or reports interference explicitly and exposure selection stays reproducible.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure event count times sample fraction and retention windows with the applicable limit: async delivery and exact exclusion policy. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: async delivery and exact exclusion policy. Measure event count times sample fraction and retention windows. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for experiments and privacy-safe analytics. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned analytics.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-212 · Log minimal randomized exposure

`Phase W · Experiments and privacy-safe analytics · Asynchronous worker · PB p.459–460 · AR p.553–554` · Status: **Planned**

- **Outcome:** Record assigned config and actual eligible impression in separate scrubbed events with data minimization.
- **Build scope:** Map analytics_events, exposure_manifest, experiment_rules, consent_snapshots and authority experiment_id and randomized_unit to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to analytics.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: analytics_events, exposure_manifest, experiment_rules, consent_snapshots. Ownership key: experiment_id and randomized_unit.
- **Race to handle:** Background push is queued but never produces a user-visible impression.
- **Done when (real path):** Assignment, delivery and true exposure are not conflated. Raw post and Drive content never enter analytics.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure event count times sample fraction and retention windows with the applicable limit: async delivery and exact exclusion policy. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: async delivery and exact exclusion policy. Measure event count times sample fraction and retention windows. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for experiments and privacy-safe analytics. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned analytics.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-213 · Measure college activation and retention

`Phase W · Experiments and privacy-safe analytics · Read and view · PB p.461–462 · AR p.555–556` · Status: **Planned**

- **Outcome:** Define activated verified student and return frequency by institution cohort under frozen rules.
- **Build scope:** Map analytics_events, exposure_manifest, experiment_rules, consent_snapshots and authority experiment_id and randomized_unit to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to analytics.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: analytics_events, exposure_manifest, experiment_rules, consent_snapshots. Ownership key: experiment_id and randomized_unit.
- **Race to handle:** Large population campus dominates simple average and tiny cohort may identify students.
- **Done when (real path):** Results show distribution and suppression, leading and lagging measures and consistent cohort denominator.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure event count times sample fraction and retention windows with the applicable limit: async delivery and exact exclusion policy. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: async delivery and exact exclusion policy. Measure event count times sample fraction and retention windows. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for experiments and privacy-safe analytics. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned analytics.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-214 · Audit ranking and moderation disparities

`Phase W · Experiments and privacy-safe analytics · Read and view · PB p.463–464 · AR p.557–558` · Status: **Planned**

- **Outcome:** Compare predefined safe aggregate screens across campus cohorts and review confidence intervals and event rarity.
- **Build scope:** Map analytics_events, exposure_manifest, experiment_rules, consent_snapshots and authority experiment_id and randomized_unit to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to analytics.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: analytics_events, exposure_manifest, experiment_rules, consent_snapshots. Ownership key: experiment_id and randomized_unit.
- **Race to handle:** A change drives fewer reports because reporting is harder, while actual complaints rise elsewhere.
- **Done when (real path):** Guardrails include completion outcomes and qualified human review rather than assuming proxy improvement.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure event count times sample fraction and retention windows with the applicable limit: async delivery and exact exclusion policy. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: async delivery and exact exclusion policy. Measure event count times sample fraction and retention windows. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for experiments and privacy-safe analytics. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned analytics.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-215 · Enforce optional analytics consent and deletion

`Phase W · Experiments and privacy-safe analytics · Asynchronous worker · PB p.465–466 · AR p.559–560` · Status: **Planned**

- **Outcome:** Drop disallowed analytics early and propagate deletion or lawful aggregation under stated policy.
- **Build scope:** Map analytics_events, exposure_manifest, experiment_rules, consent_snapshots and authority experiment_id and randomized_unit to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to analytics.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: analytics_events, exposure_manifest, experiment_rules, consent_snapshots. Ownership key: experiment_id and randomized_unit.
- **Race to handle:** Late pipeline replays older events for an opted-out person into a new warehouse partition.
- **Done when (real path):** Current consent and deletion markers prevent reintroducing prohibited linkage and the change remains verifiable.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure event count times sample fraction and retention windows with the applicable limit: async delivery and exact exclusion policy. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: async delivery and exact exclusion policy. Measure event count times sample fraction and retention windows. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for experiments and privacy-safe analytics. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned analytics.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-216 · Stop a poorly performing treatment

`Phase W · Experiments and privacy-safe analytics · Restriction and lifecycle · PB p.467–468 · AR p.561–562` · Status: **Planned**

- **Outcome:** Turn off only the treatment safely and verify existing content, read states and prior baseline remain intact.
- **Build scope:** Map analytics_events, exposure_manifest, experiment_rules, consent_snapshots and authority experiment_id and randomized_unit to the actual codebase. Persist the governing state or deletion watermark first. Revoke fresh access at the service boundary and queue authorized invalidation and reconstruction. Audit exceptional decisions and restrict case evidence. Add to analytics.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: analytics_events, exposure_manifest, experiment_rules, consent_snapshots. Ownership key: experiment_id and randomized_unit.
- **Race to handle:** A new flag rollback removes fields an older treatment client relies on.
- **Done when (real path):** Compatibility restores control path without exposing unsafe audience semantics, and metrics preserve causal evidence.
- **Proof under load:** Run delayed event, stale token, CDN or projection access, and recovery after restriction. Separate fresh denial from completion of downstream removal. Measure event count times sample fraction and retention windows with the applicable limit: async delivery and exact exclusion policy. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: async delivery and exact exclusion policy. Measure event count times sample fraction and retention windows. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for experiments and privacy-safe analytics. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned analytics.* event family when applicable. Preserve neighboring feed, data and auth callers. Prove restoration or undo only where policy and retention authorize it. A release rollback cannot automatically reopen a restricted item. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
