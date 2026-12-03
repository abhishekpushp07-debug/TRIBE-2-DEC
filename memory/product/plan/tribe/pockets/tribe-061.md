# Tribe 61 — Games II

Source phase(s): **S** · Pockets: **3** · Supplemental prompts: EP-32

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-082 · Resume an interrupted game

`Phase S · Game platform and campus competition · Read and view · PB p.194–195 · AR p.288–289` · Status: **Planned**

- **Outcome:** Load a bounded match snapshot and event sequence only for authorized participant or spectator roles.
- **Build scope:** Map game_matches, turns, result_ledger, game_seasons and authority match_id and season_id to the actual codebase. Resolve actor and eligible scope before fetching. Limit the keyset, enrich only allowed records, and apply a current authorization check at the consuming surface. Store votes or business changes through separate commands. Add to game.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: game_matches, turns, result_ledger, game_seasons. Ownership key: match_id and season_id.
- **Race to handle:** Device resumes with a stale match cursor after a reconnect surge.
- **Done when (real path):** Snapshot plus events avoid duplicated moves without opening unrelated game rooms.
- **Proof under load:** Probe authorization on cold and warm access, at page boundaries, and across stale cache and read replica lag. Record visibility and latency separately. Measure active matches, rate and retries. No monetary exposure default with the applicable limit: p95 turn accept 300 ms in verified region. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 turn accept 300 ms in verified region. Measure active matches, rate and retries. No monetary exposure default. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for game platform and campus competition. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned game.* event family when applicable. Preserve neighboring feed, data and auth callers. Here a failure must leave current visibility safe. Test reloading the old client route after enabling the new read behind its flag. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-083 · Settle leaderboards independently

`Phase S · Game platform and campus competition · Asynchronous worker · PB p.196–197 · AR p.290–291` · Status: **Planned**

- **Outcome:** Create one validated result event per finished match and rebuild scoped aggregate standings.
- **Build scope:** Map game_matches, turns, result_ledger, game_seasons and authority match_id and season_id to the actual codebase. Claim only validated work under a versioned attempt. Pass opaque resource IDs and allowed data. Commit a receipt or result under current ownership, then reconcile retries, stale callbacks and expiry. Add to game.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: game_matches, turns, result_ledger, game_seasons. Ownership key: match_id and season_id.
- **Race to handle:** A duplicate result event and an appeal case arrive during season close.
- **Done when (real path):** Reruns preserve history and contested results do not overwrite reviewed outcomes.
- **Proof under load:** Stop a worker after durable side effects and before acknowledgment, replay from the last checkpoint, and evaluate lag and duplicate handling. Measure active matches, rate and retries. No monetary exposure default with the applicable limit: p95 turn accept 300 ms in verified region. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 turn accept 300 ms in verified region. Measure active matches, rate and retries. No monetary exposure default. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for game platform and campus competition. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned game.* event family when applicable. Preserve neighboring feed, data and auth callers. Pause the scoped queue or consumer and retain durable checkpoints. Keep good jobs and avoid reissuing restricted effects on resume. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-084 · Stop a compromised or harmful game mode

`Phase S · Game platform and campus competition · Restriction and lifecycle · PB p.198–199 · AR p.292–293` · Status: **Planned**

- **Outcome:** Disable new matchmaking at the narrowest scope and define visible pending outcomes and rollback.
- **Build scope:** Map game_matches, turns, result_ledger, game_seasons and authority match_id and season_id to the actual codebase. Persist the governing state or deletion watermark first. Revoke fresh access at the service boundary and queue authorized invalidation and reconstruction. Audit exceptional decisions and restrict case evidence. Add to game.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: game_matches, turns, result_ledger, game_seasons. Ownership key: match_id and season_id.
- **Race to handle:** A new ruleset passes unit checks but breaks ongoing old-version matches.
- **Done when (real path):** Existing games remain intelligible under permitted policy, logs preserve evidence, and the rest of the app stays available.
- **Proof under load:** Run delayed event, stale token, CDN or projection access, and recovery after restriction. Separate fresh denial from completion of downstream removal. Measure active matches, rate and retries. No monetary exposure default with the applicable limit: p95 turn accept 300 ms in verified region. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 turn accept 300 ms in verified region. Measure active matches, rate and retries. No monetary exposure default. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for game platform and campus competition. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned game.* event family when applicable. Preserve neighboring feed, data and auth callers. Prove restoration or undo only where policy and retention authorize it. A release rollback cannot automatically reopen a restricted item. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
