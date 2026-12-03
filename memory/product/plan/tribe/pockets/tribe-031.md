# Tribe 31 — Home feed II

Source phase(s): **J** · Pockets: **3** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-052 · Merge high-degree sources

`Phase J · Home feeds and ranking · Read and view · PB p.133–134 · AR p.227–228` · Status: **Planned**

- **Outcome:** Pull a bounded latest window from high-degree pages and shared campus candidates at read time.
- **Build scope:** Map timeline_candidates, feed_sessions, ranking_policies and authority viewer account_id plus campus bucket to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to feed.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: timeline_candidates, feed_sessions, ranking_policies. Ownership key: viewer account_id plus campus bucket.
- **Race to handle:** A major page with large followers publishes many times in one minute.
- **Done when (real path):** No giant per-recipient write is forced, merged results meet diversity and latency limits.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure cap candidate sources, overfetch and hydration per request with the applicable limit: first page server p95 450 ms floor; 350 ms stretch under the same envelope. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: first page server p95 450 ms floor; 350 ms stretch under the same envelope. Measure cap candidate sources, overfetch and hydration per request. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for home feeds and ranking. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned feed.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-053 · Record a feed preference

`Phase J · Home feeds and ranking · Authoritative write · PB p.135–136 · AR p.229–230` · Status: **Planned**

- **Outcome:** Apply hide, show less or topic controls through canonical viewer-owned settings and minimal structured feedback.
- **Build scope:** Map timeline_candidates, feed_sessions, ranking_policies and authority viewer account_id plus campus bucket to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to feed.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: timeline_candidates, feed_sessions, ranking_policies. Ownership key: viewer account_id plus campus bucket.
- **Race to handle:** A delayed ranking model still prioritizes a hidden subject.
- **Done when (real path):** Authoritative hard exclusions win, and experiment analytics retain only eligible exposure policy metadata.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure cap candidate sources, overfetch and hydration per request with the applicable limit: first page server p95 450 ms floor; 350 ms stretch under the same envelope. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: first page server p95 450 ms floor; 350 ms stretch under the same envelope. Measure cap candidate sources, overfetch and hydration per request. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for home feeds and ranking. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned feed.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-054 · Promote a ranking candidate

`Phase J · Home feeds and ranking · Asynchronous worker · PB p.137–138 · AR p.231–232` · Status: **Planned**

- **Outcome:** Canary a versioned ranker with a deterministic fallback and review of safety/representation by campus.
- **Build scope:** Map timeline_candidates, feed_sessions, ranking_policies and authority viewer account_id plus campus bucket to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to feed.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: timeline_candidates, feed_sessions, ranking_policies. Ownership key: viewer account_id plus campus bucket.
- **Race to handle:** A treatment increases views but sharply decreases contributor diversity in a smaller college.
- **Done when (real path):** Health and safety guardrails hold rollout, provenance labels are intact and the control ranker restores easily.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure cap candidate sources, overfetch and hydration per request with the applicable limit: first page server p95 450 ms floor; 350 ms stretch under the same envelope. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: first page server p95 450 ms floor; 350 ms stretch under the same envelope. Measure cap candidate sources, overfetch and hydration per request. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for home feeds and ranking. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned feed.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
