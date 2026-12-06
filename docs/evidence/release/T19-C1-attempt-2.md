# T19-C1 attempt 2 — refused by the perf gate (pass 1 of 3), not cut

Per D-81 item 4 this was the fresh candidate; it was refused, so there is no third attempt.
Labels: **measured**, **inferred**, **guessed**.

## Candidate
- Tree: `78ee73b` (clean tracked tree) — measured.
- Gate pause set (derived from `leases.KINDS`): relay, security_notice, replay, security_state,
  storage_sweeper, erasure, safety_triage, safety_actions — all paused, verified by status — measured.
- Record: `T19-C1-perf-20261206T014416Z.json` (per-test results; junit `sha256:531cc97361d73…`) — measured.

## Pass 1 (load before: 0.053 per CPU, limit 0.25) — measured
| test | outcome | seconds |
|---|---|---|
| `e1_tests/test_tscheck_t14_jrn20_poison_isolation.py::test_poison_entity_does_not_block_healthy_surge` | passed | 7.90 |
| `tests/test_t14_p1_replay.py::test_q5_q8_jrn17_replay_of_10000_keeps_sign_in_p95_and_live_lag` | passed | 14.68 |
| `tests/test_t14_p2_dlq.py::test_jrn20_q3_q8_poison_entity_does_not_hold_up_2000_healthy_events` | failure | 70.92 |
| `tests/test_t15_p5_projection.py::test_q3_notice_lag_must_holds_beside_the_projection_consumer` | failure | 105.03 |

Summary line: `2 failed, 2 passed, 10 warnings in 121.67s`. Passes 2 and 3 did not run — measured.

## Safety workers during the gate — measured
Preview safety lease docs (safety_triage, safety_actions) and all six safety collections were
byte-identical before and after the gate: zero writes, no new lease.

## Cause
- Both failures are Q-3 notice-lag Musts; the diagnosis run (`T19-C1-diagnosis.md`) failed the
  same Must at 5.4 s vs 5 s — measured.
- No product cause found. The pause set was complete and the preview safety workers idle — measured.
- The T19 additions (triage consumer and action reconciler loops) run inside each test's own worker
  process as idle reads each interval; whether that moves Q-3 has not been measured — inferred.

## Not written — measured
No manifest, no `docs/contracts/released/T19-C1.openapi.json`, no new `RELEASE_COMMIT` stamp;
`/api/v1/release` still reports `manifest_id: T18-C1`.

## Q-10 (accepted for T19 by D-81; measured once against the live server)
- Priority-lane p95 unflooded: 48.0 ms (median 46.1 ms).
- Priority-lane p95 while 32 report streams flood at 2× the safety cap of 16: 107.2 ms (median 47.1 ms);
  40/40 priority requests 200; flood shed 362/724 with 503.
- Must (< 500 ms): met. Plan (within 10%): not met (2.23×) — **open item** per D-81.
