# T19-C1: D-81 diagnosis of attempt 1, and the perf tooling fix

Labels: **measured** (run and seen), **inferred** (from code or results).

## Diagnosis run
The 4 perf tests, run once outside the gate (`python -m pytest -q -p no:cacheprovider -m perf --durations=0`), under
the gate's calm conditions:
- **Load:** 0.061 per CPU before the run.
- **Pause:** preview workers paused through the same audited `ops pause --kind all` (operator `E1-perf-diag`) and
  resumed in `finally`.
- **Pause set (measured):** all 8 registered kinds read paused: `erasure`, `relay`, `replay`, `safety_actions`,
  `safety_triage`, `security_notice`, `security_state`, `storage_sweeper`. So the inferred lead, that the pause set
  missed the new kinds, is **ruled out**: `ops pause --kind all` already expands to `leases.KINDS`.

| test | outcome | seconds |
|------|---------|--------:|
| `e1_tests/test_tscheck_t14_jrn20_poison_isolation.py::test_poison_entity_does_not_block_healthy_surge` | passed | 6.96 |
| `tests/test_t14_p2_dlq.py::test_jrn20_q3_q8_poison_entity_does_not_hold_up_2000_healthy_events` | **failed** | **61.89** |
| `tests/test_t14_p1_replay.py::test_q5_q8_jrn17_replay_of_10000_keeps_sign_in_p95_and_live_lag` | passed | 75.40 |
| `tests/test_t15_p5_projection.py::test_q3_notice_lag_must_holds_beside_the_projection_consumer` | passed | 38.83 |

- **The failure:** the T14 **Q-3 pooled notice-lag Must**, measured at 5.4 s against 5 s (`assert 5.4 < 5`), in the test's own
  worker process on a throwaway database.
- **The same test failed attempt 1** (inferred: same 1 failed / 3 passed shape; that pass kept no per-test output).

## Cause
No product cause was found.
- **The new T19 worker loops** (`safety_triage`, the `safety_actions` reconciler) are, when idle, only a pause read
  and a `has_todo` read per interval, with no lease and no write (inferred from `worker.py`; not measured separately).
- **This Must has failed by small margins before** (measured, earlier evidence): 5.06–5.44 s in phase-015/016/018
  runs, against about 4.1–4.2 s when run alone.
- I did not run any A/B comparison (D-81 allows one diagnostic run). So whether T19 adds anything to this margin is
  **not measured**.

## Tooling fix (this commit)
- **Per-test results:** `modules.platform_release.perf.run_pass` writes a junit file per pass and records each test
  (`<file>::<name>`, outcome, seconds) plus the junit hash, labelled `sha256:`. There is no PII; these are test ids
  only.
- **Records:** `gate(record=...)` writes the refusal or success record with every pass's per-test results. The
  candidate CLI keeps it as `docs/evidence/release/<id>-perf-<utc>.json` either way, and the manifest's `perf.results`
  carries the same per-test list. A refusal message names each test with its outcome and time.
- **Pause set:** `pause_kinds()` is derived from `platform_events.leases.KINDS`. After the pause, `verify_paused()`
  refuses unless every registered kind reads paused, so a future kind can't be missed.
- **Test:** `modules/platform_release/tests/test_candidate.py::test_d81_...` covers:
  - the pause set equals `leases.KINDS` and the `ops` `all` set;
  - a missing kind refuses;
  - junit parsing;
  - the refusal record and the success record (3 passes, per-test, `sha256:`-labelled junit, no `@`).
  - `platform_release/tests`: 53 passed.
