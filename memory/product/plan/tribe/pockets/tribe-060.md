# Tribe 60 — Games I

Source phase(s): **S** · Pockets: **3** · Supplemental prompts: none

> Generated word-for-word from the owner's two Tribe books (Implementation Playbook = "PB", Architecture and Scale = "AR").
> Record names are the books' *candidate* names. Map them to the real datastore once decision D-01 is made (see `../../02-decision-register.md`).
> Run each pocket on its own, in order. Each pocket goes through 5 steps: Scope → Design → Build → Independent proof → Release check (`../../04-pocket-method.md`).
> Every pocket starts **flag-off** and ends at `Completed` only when its proof passes on the final commit.

## CS-079 · Create a turn-based match

`Phase S · Game platform and campus competition · Authoritative write · PB p.188–189 · AR p.282–283` · Status: **Planned**

- **Outcome:** Create an invitation-only match under game version, cross-campus eligibility and reasonable limits.
- **Build scope:** Map game_matches, turns, result_ledger, game_seasons and authority match_id and season_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to game.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: game_matches, turns, result_ledger, game_seasons. Ownership key: match_id and season_id.
- **Race to handle:** The same game invite is requested from two offline devices.
- **Done when (real path):** One intended match and invite effect exist and accepting it confirms current membership.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure active matches, rate and retries. No monetary exposure default with the applicable limit: p95 turn accept 300 ms in verified region. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 turn accept 300 ms in verified region. Measure active matches, rate and retries. No monetary exposure default. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for game platform and campus competition. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned game.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-080 · Accept or decline game invitation

`Phase S · Game platform and campus competition · Authoritative write · PB p.190–191 · AR p.284–285` · Status: **Planned**

- **Outcome:** Apply participation consent, match seat count and block policy at the invite transition.
- **Build scope:** Map game_matches, turns, result_ledger, game_seasons and authority match_id and season_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to game.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: game_matches, turns, result_ledger, game_seasons. Ownership key: match_id and season_id.
- **Race to handle:** One user accepts after blocking the inviter on another device.
- **Done when (real path):** The newest block controls access and no session view leaks a restricted profile.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure active matches, rate and retries. No monetary exposure default with the applicable limit: p95 turn accept 300 ms in verified region. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 turn accept 300 ms in verified region. Measure active matches, rate and retries. No monetary exposure default. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for game platform and campus competition. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned game.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.

## CS-081 · Commit an authoritative move

`Phase S · Game platform and campus competition · Authoritative write · PB p.192–193 · AR p.286–287` · Status: **Planned**

- **Outcome:** Validate move against versioned rules and expected turn sequence with idempotent result handling.
- **Build scope:** Map game_matches, turns, result_ledger, game_seasons and authority match_id and season_id to the actual codebase. Check role, scope and expected revision at the writer. Apply a single bounded transaction, or a compare-and-set state transition and an outbox record for durable downstream effects. Preserve definitive retry behavior. Add to game.* only if the approved contract needs an event.
- **Records and owner key:** Candidate records: game_matches, turns, result_ledger, game_seasons. Ownership key: match_id and season_id.
- **Race to handle:** A slow client submits an old move after the opponent's accepted action.
- **Done when (real path):** The server rejects or deduplicates the stale intent and sends a coherent state refresh.
- **Proof under load:** Send identical requests, a mismatched retry and two overlaps near the commit boundary. Verify rows plus any durable user-visible side effects. Measure active matches, rate and retries. No monetary exposure default with the applicable limit: p95 turn accept 300 ms in verified region. Report successful and refused work, p50/p95/p99 where supported, and differences from baseline.
- **Reference budget (proposed):** Proposed control: p95 turn accept 300 ms in verified region. Measure active matches, rate and retries. No monetary exposure default. Keep amount offered, accepted, completed and rejected separate. Report cold, warm and failure periods for the tested device, cluster and corpus.
- **Isolation under load:** Reserve an explicit budget for game platform and campus competition. Preserve priority controls and the existing working routes. Shed optional retries and queue replay before they consume the protected control budget.
- **Release seam and rollback:** Add optional consumers only through a versioned game.* event family when applicable. Preserve neighboring feed, data and auth callers. Disable new admissions for this operation and keep committed state intact. Re-run queued and old-version consumers against that state. Run neighboring approved journeys and include a test combining old clients, current actors and stale artifacts where meaningful.
