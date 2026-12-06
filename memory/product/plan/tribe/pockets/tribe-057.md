# Tribe 57 — Video on demand II

Source phase(s): **Q** · Pockets: **3** · Supplemental prompts: EP-29

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-070 · Switch quality and resume playback

`Phase Q · Video on demand · Read and view · PB p.170–171 · AR p.264–265` · Status: **Planned**

- **Outcome:** Honor data saver and caption preferences. Record session position without polling a canonical DB on each segment.
- **Build scope:** Map video_assets, transcode_runs, renditions, playback_policy and authority video_id in author cell to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to video.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: video_assets, transcode_runs, renditions, playback_policy. Ownership key: video_id in author cell.
- **Race to handle:** A quality switch happens near an interrupted segment and app backgrounding.
- **Done when (real path):** The player resumes from safe position and bounded retry without producing unbounded metered traffic.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure source minutes, rendition minutes, realized delivered bytes with the applicable limit: screen p95 metadata 400 ms. First frame by network cohort. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: screen p95 metadata 400 ms. First frame by network cohort. Measure source minutes, rendition minutes, realized delivered bytes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for video on demand. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned video.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-071 · Create captions and accessibility tracks

`Phase Q · Video on demand · Asynchronous worker · PB p.172–173 · AR p.266–267` · Status: **Planned**

- **Outcome:** Accept supplied captions or approved generated draft tracks with language and review metadata.
- **Build scope:** Map video_assets, transcode_runs, renditions, playback_policy and authority video_id in author cell to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to video.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: video_assets, transcode_runs, renditions, playback_policy. Ownership key: video_id in author cell.
- **Race to handle:** A corrected caption is published while an older transcoding job finalizes.
- **Done when (real path):** New validated captions stay linked to the right video version and outdated output is fenced.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure source minutes, rendition minutes, realized delivered bytes with the applicable limit: screen p95 metadata 400 ms. First frame by network cohort. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: screen p95 metadata 400 ms. First frame by network cohort. Measure source minutes, rendition minutes, realized delivered bytes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for video on demand. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned video.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-072 · Unpublish video and rights claims

`Phase Q · Video on demand · Restriction and lifecycle · PB p.174–175 · AR p.268–269` · Status: **Planned**

- **Outcome:** Apply safety or rights status, remove discovery and new grants, and preserve audited reason and appeal eligibility.
- **Build scope:** Map video_assets, transcode_runs, renditions, playback_policy and authority video_id in author cell to the actual codebase. Persist the governing state or deletion watermark first. Revoke fresh access at the service boundary and queue authorized invalidation and reconstruction. Audit exceptional decisions and restrict case evidence. Add to video.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: video_assets, transcode_runs, renditions, playback_policy. Ownership key: video_id in author cell.
- **Race to handle:** A scheduled clip encoder attempts to reactivate a video after restriction.
- **Done when (real path):** Publication never reopens automatically, and CDN plus provider cleanup stays traceable.
- **Proof under load:** Run delayed event, stale token, CDN or projection access, and recovery after restriction. Separate fresh denial from completion of downstream removal. Measure source minutes, rendition minutes, realized delivered bytes with the applicable limit: screen p95 metadata 400 ms. First frame by network cohort. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: screen p95 metadata 400 ms. First frame by network cohort. Measure source minutes, rendition minutes, realized delivered bytes. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for video on demand. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned video.* event family when applicable. Preserve neighboring feed, data and auth callers. Prove restoration or undo only where policy and retention authorize it. A release rollback cannot automatically reopen a restricted item. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
