# T21 P1: temporary restrictions (CS-139, REQ-189 to REQ-193)

Labels: **[M]** measured, **[I]** inferred, **[G]** guessed. Numbers come from `measure.json` (written by
`tests/test_t21_p1_trust.py`).

## Built
- **`modules/trust/`:**
  - **Capability registry:** `profile.edit`, `profile.avatar`, `safety.appeal` and `relationships.block_mute` are restrictable. `safety.report` is registered and never restrictable.
  - **`trust.check(actor, capability)`:** returns `None` or `{capability, until}`, and fails closed on an undeclared key. `refusal()` gives `403 restricted` with `capability` and `until`.
  - **Collections:** `trust_restrictions`, `trust_restriction_heads` and `trust_abuse_signals`, plus 2 index migrations. The schema is now 46/46 completed and verified, with an empty plan.
- **The check is wired into every write path:**
  - `PATCH /profile/me`;
  - `POST` and `DELETE /profile/me/avatar`, and `POST /storage/uploads` when the purpose is `avatar`;
  - `POST` and `DELETE /blocks`, and `POST` and `DELETE /mutes`;
  - `POST /safety/appeals`. A restriction on `safety.appeal` never blocks appealing the restriction itself.
- **`restrict_account`:**
  - It is a safety action in the existing intent-first, crash-safe flow: the intent carries `capabilities`, `duration` and the fixed `until`, and the effect writes one row keyed by the decision ID.
  - It closes the case, and it is restrictive, so it is noticed and appealable.
  - The moderator role is offered it through the vocab, with `restrict_capabilities` and `restrict_durations` (additive keys).
  - A head CAS allows one standing restriction per account. The loser of a race is aborted with `409 case_changed`, and an aborted or lifted decision releases the head.
- **Ending a restriction:**
  - It expires at read time.
  - A lead can lift it: `POST /api/v1/safety/restrictions/{restriction_id}/lift`. The lift is logged first, as one `lift_restriction` row in `safety_decisions`, then applied.
  - Reversing the appeal lifts it (appeal plan `lift`, effect `lifted`).
- **Notices:** `notices/mine` gains an additive `restriction` object (`capabilities`, `until`, `state`: `active`, `ended` or `lifted`) on `restrict_account` notices only.
- **Abuse signals** (IDs only; one row per kind, account and UTC day):
  - **Kinds:** `blocks_received` (on each new block), `report_limit` (on a `429 report_limit`) and `upload_rejected` (on `purpose_unknown`, `type_not_allowed` or `too_large`).
  - **Sustained levels:** 21 or more (blocks), 3 (report limit) and 5 (uploads).
  - A sustained signal opens one S2 review case (`kind: signal`, deterministic ID) through safety's `cases.open_signal_case`. It never restricts.
  - No IP address is recorded or used.
- **Contracts:**
  - OpenAPI snapshot regenerated, with 192 additive lines.
  - The pins were updated: the route digest, the T13 JRN-10 route list and the T16 JRN-64 digest.
  - The lift route is in mobile `unchecked`.
  - The contract check gives `[]` against T20-C1 [M].

## Proofs [M]
- **JRN-130:**
  - A moderator restricts B for 24 h on `profile.edit` and `profile.avatar`. The edit gets `403 restricted` with `profile.edit` and `until`, and the avatar upload gets `403 restricted` with `profile.avatar`.
  - B's read gives 200, B's block 200 and B's report 201. `profile_rev` is unchanged by the refusal.
  - The notice shows `restrict_account`, `harassment`, both capabilities, `until` and `state: active`.
  - No session was revoked and the account still exists (never a ban, a sign-out or an erasure).
  - On the short test clock (+24 h 5 s), the edit gives 200 and the notice state becomes `ended`.
- **Q-1:** 200 restricted attempts across all 9 write-path calls, 0 succeeded, every status `403`.
  - **Deltas, using each owner's own database and real fields:** blocks (`by.account`) 0, mutes (`viewer`) 0, uploads (`owner`) 0, appeal cases 0, `profile_rev` unchanged.
  - **Collections queried:** `relationships_blocks`, `relationships_mutes`, `storage_assets`, `safety_cases`.
  - **Positive control:** an unrestricted member's block, upload and mute (200/201/200) each show +1 through the same queries.
- **Q-5:** p95 for `trust.check` is 0.386 ms (median about 0.37 ms) over 200 warm writes. The limit is 20 ms.
- **JRN-131:**
  - Two moderators restrict B at once: `[200, 409]`, the loser's code is `case_changed`, and exactly 1 restriction row exists.
  - A moderator's lift gives 403. The lead's lift gives 200 (`lifted`), and a repeat gives `409 restriction_not_active`. There is 1 `lift_restriction` log row, and B's edit then gives 200.
  - A new restriction that includes `safety.appeal` can still be appealed (201). Reversing it gives `[200, "lifted"]` and the state is `lifted`.
- **Q-2:** 200 accounts signed in from one IP (`203.0.113.7`) in 2.1 s with 0 refusals and 0 signal rows.
- **JRN-132:**
  - 30 members block B within the day: 1 signal row (`blocks_received`, count 30, fields `_id`, `account`, `case_id`, `count`, `first_at`, `kind`, `last_at`).
  - 1 open S2 `signal` case, 0 restrictions, and `trust.check` gives `None`.
- **Q-6:** `restrict_account` was killed at `prepared`, `locked`, `effect`, `committed` and `reviewed`, 20 times each (100 kills). Each point also got one real SIGKILL in a child process (exit code −9 ×5).
  - After a resume (the same request again, or the reconciler), each round is either `applied` with exactly 1 row, the case closed and the head on this decision, or `aborted` with 0 rows and the case open.
  - Violations: 0 across 105 rounds.

## Suite, gates, preview [M]
- **Run 1:** 16 failed.
  - **Causes:**
    - The preview backend was still serving the P0 code: uvicorn does not reload, so the route list and digest parity checks failed.
    - Three exact-shape tests (schema discovery prefixes, the ledger count 44 → 46, the vocab keys).
    - The notice key, which is now only added for restrictions.
    - The route pins.
    - A P0 evidence line with literal test addresses (a hygiene hit), now reworded.
  - One privacy-log check (a JWT in the backend log) passed on rerun after the restart [I: test traffic from the stale server].
- **Fixes:** restart, update those pins and tests, reword the evidence line.
- **Run 2:** 1021 passed, 6 skipped, 0 failed. The account guard swept 57 accounts.
- **After run 2:**
  - Q-1 gained positive controls and real field names (`by.account`). The earlier `by` query matched nothing, so the earlier "blocks 0" was trivially true.
  - The purge now also removes the account's own trust rows.
  - The P1 file (5 passed) and the P0 file (2 passed) were rerun on their own afterwards. The full suite was not run a third time.
- **Gates:** contract `[]`, events `ok []`, policy `[]`, schema plan `[]`. Harness exit 0, hygiene clean (628 files).
- **Preview** (collections queried: `identity_accounts`, `identity_sessions`, `safety_staff`, `safety_cases`, `trust_restrictions`, `trust_abuse_signals`, `storage_holds`, `events_dlq`; `trust_restriction_heads` is absent):
  - 1 account, 0 test-address accounts.
  - Staff 0, every `safety_*` collection 0, `trust_restrictions` 0, storage holds 0, open DLQ 0.
  - Workers all 9 unpaused, scopes `{}`, breaker closed and not forced.
  - The live checks had left 10 `trust_abuse_signals` rows on preview (8 `blocks_received`, 2 `upload_rejected`). All of their owners had already been deleted and none had opened a case, so they were deleted.

## Deviations
- **Signal window:** it is a UTC day (`<kind>:<account>:<yyyymmdd>`), not a rolling 24 h.
- **Sustained levels:** the report-limit (3) and upload (5) levels are my choice [G: not set in the plan].
- **Untested signals:** `report_limit` and `upload_rejected` are wired but not exercised by a test [I].
- **Validation runs first:** a write whose body is invalid still gets `422` before the restriction check (FastAPI validates first). Q-1 uses valid bodies.
- **Shared pin:** the lift route shares the T13 JRN-10 route pin, as the T20 routes did.
