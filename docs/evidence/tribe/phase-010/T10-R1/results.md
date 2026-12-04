# Results · T10-R1 · re-running a backfill, start-up catch-up, below-target contract proof, `--budget-ms 0`

## Impact list (all inside `backend/modules/platform_schema/`, its tests and `docs/`)
- `ledger.reopen`: a new fenced attempt on a `completed` record. One pipeline update pushes the finished attempt (attempt, state, counts, checkpoint, completed_at) onto `history`, then starts the checkpoint and counts from empty.
- `runner.rerun`: backfill only. It reopens the record and runs the normal `_backfill`, which updates only documents still below target (conditional update, so it is idempotent).
- **`runner.run` catch-up**, which the start-up runner and the operator `run` both use: for each `completed` backfill, one existence probe (`find_one(pending, {_id: 1})`). Only if a document is below target does it call `rerun`. The record gets `catch_up: true`.
  - Why this design: it is the lightest correct one. It adds one indexed-or-small existence query per completed backfill at start-up, and no new ledger state or schedule. The work itself keeps the backfill's own throttles: windows of 500, the fenced checkpoint, and the automatic pause on probe latency.
  - A full count would scan more and decide nothing extra. Re-queueing a planned record would lose the attempt history.
- `contract.contract`: the zero-usage proof also counts documents below the collection's current `schema_v` (`registry.current_version`), and refuses if any are found ("N documents below schema_v T"). The count is recorded in `proofs.below_target`.
- `cli.py`: a new `rerun ID [--budget-ms N]`. `--budget-ms` is passed when it `is not None`, so 0 is honoured for `run`, `resume` and `rerun`.
- `backend/tests/test_t10_r1_rerun.py`.

## Measured
| check | result |
|---|---|
| `tests/test_t10_r1_rerun.py` | 5 passed |
| Rerun (test) | after 6 accounts in the old-binary shape: attempt 2 offered 506, accepted 6, completed 6, and `history` keeps attempt 1 (offered 500). A rerun with nothing below target: attempt 3, accepted 0, history `[1, 2]` |
| Catch-up (test) | nothing below target → `run` returns `[]` and the attempt doesn't change. After 3 old-binary documents, `run(auto)` catches up (`catch_up: true`), attempt 2, 0 left |
| Contract below target (test) | blocked with "1 documents below schema_v 1" |
| `--budget-ms 0` (test) | `run`, `resume` and `rerun` each receive `budget_ms=0.0` |
| **Preview `identity_accounts`** (`preview_*.json`) | **0 documents below v1** of 322, 30 locked |
| How preview got there (`preview_ledger_history.json` + backend log) | saving `runner.py` reloaded the backend with the runner flag on. At 06:23:54 the **start-up catch-up** ran by itself and lifted the **6** T9-C1 `t10mix` accounts as attempt 2 (offered 322, accepted 6). My operator `rerun` (attempt 3) and a second `rerun` (attempt 4) then found 0 to lift. History keeps attempts 1–3 |
| Regressions (`/tmp/t10/r1`) | harness read-only exit 0 (hygiene clean, 332 files); identity 37; flags 41; release 47; C2 and C3x 26; T9 25; T10 40 — all passed |
