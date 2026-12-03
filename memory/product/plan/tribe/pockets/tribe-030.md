# Tribe 30 — Home feed I

Source phase(s): **J** · Pockets: **3** · Supplemental prompts: EP-11, EP-12

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-049 · Load an original home feed

`Phase J · Home feeds and ranking · Read and view · PB p.127–128 · AR p.221–222` · Status: **Planned**

- **Outcome:** Blend verified campus, followed people, tribe and selected discovery with clear reason labels and tested diversity caps.
- **Build scope:** Map timeline_candidates, feed_sessions, ranking_policies and authority viewer account_id plus campus bucket to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to feed.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: timeline_candidates, feed_sessions, ranking_policies. Ownership key: viewer account_id plus campus bucket.
- **Race to handle:** One candidate source is slow or temporarily unavailable.
- **Done when (real path):** Partial source failover returns a coherent authorized feed with a scoped fallback metric and no timed-out cascade.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure cap candidate sources, overfetch and hydration per request with the applicable limit: first page server p95 450 ms floor; 350 ms stretch under the same envelope. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: first page server p95 450 ms floor; 350 ms stretch under the same envelope. Measure cap candidate sources, overfetch and hydration per request. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for home feeds and ranking. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned feed.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-050 · Paginate an existing feed

`Phase J · Home feeds and ranking · Read and view · PB p.129–130 · AR p.223–224` · Status: **Planned**

- **Outcome:** Use a bounded cursor keyed to ranking and eligibility epochs with duplicate suppression.
- **Build scope:** Map timeline_candidates, feed_sessions, ranking_policies and authority viewer account_id plus campus bucket to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to feed.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: timeline_candidates, feed_sessions, ranking_policies. Ownership key: viewer account_id plus campus bucket.
- **Race to handle:** A privacy epoch changes while the user scrolls a fixed-ranked list.
- **Done when (real path):** The cursor cannot grant access, invalid candidates are removed and the app explains any necessary refresh.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure cap candidate sources, overfetch and hydration per request with the applicable limit: first page server p95 450 ms floor; 350 ms stretch under the same envelope. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: first page server p95 450 ms floor; 350 ms stretch under the same envelope. Measure cap candidate sources, overfetch and hydration per request. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for home feeds and ranking. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned feed.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-051 · Generate low-degree fanout

`Phase J · Home feeds and ranking · Asynchronous worker · PB p.131–132 · AR p.225–226` · Status: **Planned**

- **Outcome:** Materialize candidate post IDs by viewer or campus asynchronously under a bounded jobs budget.
- **Build scope:** Map timeline_candidates, feed_sessions, ranking_policies and authority viewer account_id plus campus bucket to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to feed.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: timeline_candidates, feed_sessions, ranking_policies. Ownership key: viewer account_id plus campus bucket.
- **Race to handle:** One college receives a cross-campus burst during an event.
- **Done when (real path):** The backlog is isolated, author publication stays available and a pull fallback handles eligible reads.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure cap candidate sources, overfetch and hydration per request with the applicable limit: first page server p95 450 ms floor; 350 ms stretch under the same envelope. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: first page server p95 450 ms floor; 350 ms stretch under the same envelope. Measure cap candidate sources, overfetch and hydration per request. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for home feeds and ranking. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned feed.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
