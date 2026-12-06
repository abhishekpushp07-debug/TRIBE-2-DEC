# HANDOVER — T20 P2a2 (appeals, backend): what is left, and what the next agent needs to know

Written by E1 at a clean point because context ran low. Labels: **measured**, **inferred**, **guessed**.

## Done in this commit (T20 P2a part 1)
- **D-88 cleanup follow-up** (measured):
  - `e1_tests/devhelp._remove_synthetic_profile`: the public T18 `profile.store.erase` (handle retired, every field
    value gone, one IDs-only `profile.changed`), then the erased tombstone record is deleted. Called by
    `_dispose_synthetic` (so by `delete_account` / `delete_accounts`, tscheck accounts only), after the T16
    disposition of the account's assets.
  - One-time run, same rule (owner account gone and no `identity_deletions` record) restricted to the owners of
    the P1-R1 leftover assets: **17 profile records removed, 0 left, 17 audit rows** (`storage_audit`, kind
    `synthetic_cleanup_profile`, owner ID, count, operator, reason; no PII). D-88 named 15; 2 more appeared from the
    P1-R1 suite's live tests, which ran before this follow-up (inferred).
  - **Not removed, needs a ruling:** preview holds **518** profile records with no account: **492** match the
    synthetic rule (most from e1 runs whose accounts had no assets, inferred) and **26** have a real
    `identity_deletions` record (erasure tombstones, kept by design). The helper is in `/tmp/lean/orphan_profiles.py`
    (not committed); widening it to all 492 is a one-line change.
- **Suite (measured):** 981 passed, 6 skipped (one run, after the helper change; its live e1 tests used it).
  After the suite: orphan profile records 501, synthetic 475 (= 492 − 17: the suite's own live tests left none).
- **Gates (measured):** contract `[]` (N-1 `T19-C1`), events `True []`, policy `[]`; harness exit 0, hygiene clean
  (594 files). Preview: workers unpaused, scopes `{}`, 0 open DLQ, breaker closed (auto), staff 0, safety cases 0.

## Not done: all of the P2a build (REQ-166–REQ-173, JRN-118–JRN-121, Q-4, Q-5, Q-8, crash)
Nothing of notices, appeals, independent review or the appeal decision is written. Requirement text read:
REQ-166–REQ-173, JRN-118/119, Q-4, Q-8 (not yet: JRN-120/121, Q-5, D-86–D-88 beyond the cleanup line).

### Design facts found in the code (measured unless marked)
1. **One open case per subject:** `safety_cases` has a unique partial index `open_subject` on `subject` where
   `open: true` (`modules/safety/migrations.py:45`), and `open_dedupe` (line 33). An appeal case on a subject whose
   report case is still open (or a second appeal) would hit it. Options: (a) a schema migration that narrows the
   partial filters to `kind != "appeal"` (T10 migration machinery, a new `safety.000N`), or (b) keep appeal cases in
   their own collection. `access.decide` already understands `case.kind == "appeal"` with purpose
   `appeal_review`, and `claim_next`/queues work on `safety_cases`, so (a) reuses the most (inferred).
2. **Lane `A`:** `policy.QUEUES = ("L", "S0", "S1", "S2", "S3")` and `SEVERITY_ORDER` drive claim-next and the queue
   view; lane `A` must be added there and to `staff.queues` / the staff grant lanes (grants list lanes explicitly;
   `make_staff` in tests passes `policy.QUEUES`).
3. **Window and clock:** `policy.APPEAL_WINDOW = 14 days` exists (P1). Decision time = the intent's `at`
   (`safety_decisions.at`); restrictive actions = `policy.RESTRICTIVE`.
4. **Idempotency:** `idempotency.register("safety.report", "POST", router.prefix, _actor_scope, db)` in
   `modules/safety/routes.py:112` is the pattern for the appeals POST (sealed replay, T11 conflict on a mismatched
   body). A replay of an accepted appeal after the close is served by the sealed first answer (inferred), which
   satisfies REQ-168. For a *new* key: check the window by the server clock **before** returning an existing appeal,
   or JRN-119's "new appeal after the close gets 409" contradicts REQ-169 (decide and record it).
5. **Uniqueness under races:** a deterministic appeal ID (e.g. `apl_<decision_id>`) with insert-or-DuplicateKey gives
   "exactly 1 appeal" under overlapping requests (inferred; P1-R1 used the same idea for `hold_ev_<decision>`).
6. **Cursor:** `GET /api/v1/reports/mine` (`modules/safety/routes.py:95`) is the T11 cursor pattern
   (`platform_api.cursor.open_cursor`, `invalid_cursor`, `NO_STORE`) for `notices/mine`.
7. **Intent-first decision:** `actions.py` — `CRASH_POINTS = ("prepared", "locked", "effect_profile", "effect",
   "committed", "reviewed")`, `_hook(hooks, point)`, `reconcile_once` (lease, older-than claim TTL), the
   `--crash-at` CLI at the bottom (real SIGKILL), and `tests/test_t19_p3ar1_crash.py` as the 20×-per-point plus
   SIGKILL template. The CLI builds the staff dict with `scope: platform` (P1).
8. **Reversal effects available:** `unhide_profile` effect (HIDDEN delete + `profiles.bump_policy_epoch`);
   `_restricted(subject)` asks `disposition.held` (legal holds only since P1-R1) — reuse it for REQ-172.
   `clear_fields` snapshot values are on `D["evidence"]["fields"]` with `D["profile_rev_before"]`;
   `remove_avatar` reversal = record only.
9. **Independence (REQ-170):** "acted on the original case" = the decider (`safety_decisions.staff`) plus every
   staff ID in that case's decisions and claims history (`safety_case_versions` holds claim/rev history, inferred).
10. **Event choice:** `moderation.appeal_received` is only needed if a consumer must react (inferred: triage is
    report-only, so none may be needed; record the choice).

### Pitfalls met in T20 (measured)
- A new route needs: `tests/harness/added_routes.py`, the routes digest in
  `e1_tests/test_tscheck_t13_jrn10_regression.py` (+ the route list there) and
  `e1_tests/test_tscheck_t16_jrn64_regression.py` (digest suffix), then `python -m modules.platform_api.contract
  snapshot`; `/api/v1/release` shows the live digest after a backend restart. New modules that call T16 must be added
  to the map in `tests/test_t16_p5_breaker.py`.
- e1 live tests hit the running backend: `sudo supervisorctl restart backend` before the suite.
- Probing loops hit the T11 per-actor budget (`safety`: 60/20 s): call `budgets.reset()` per probe in tests.
- A module-level `now` in a test goes stale over a 19-minute suite (H2).
- Restoring suite-rewritten `measure.json`: `git diff --name-only | grep measure.json | xargs -r git checkout --`
  (a glob with a missing path aborts the whole checkout silently).
- Never write the preview database name into evidence (hygiene check).
