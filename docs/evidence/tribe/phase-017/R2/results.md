# T17-R2 (D-53): deterministic or isolated timing tests. Tests only

No product code changed, and no limit was raised: 220 ms and 5 s stay as they were.

## 1. Tribe 7 `test_q3_p99_to_fallback_when_the_provider_stalls`: now deterministic
It was already `load_isolated` (T15-R2), yet it failed in T17-R1 run 1 at p99 251.64 ms against 220. Isolation only
keeps other *tests* out; load from outside the session (the gates, a bundler, another agent) still slowed the loop.

The wrapper's clock can be injected, because `client.time` is a module attribute. The test now runs on
`_VirtualClock`, an `asyncio.SelectorEventLoop`:
- `time()` is virtual and moves only when the loop would sleep with nothing ready (it jumps to the next timer). A
  loop that would block with no timer waits on real I/O as usual.
- `client.time.monotonic` is the same virtual clock. The deadline (`asyncio.wait_for`), the 30 s stall and the
  measured `Result.ms` all run on it.
- The kill-switch read (`state.usable`, cached 1 s; one flag read per burst) is warmed first on a real loop, so the
  measured burst does no real I/O.
- Assertions:
  - unchanged: every call falls back with outcome `timeout`, the provider is called 200 times, and p99 is
    within deadline + 20 ms;
  - new: the burst's real wall time is under 5 s, which proves no 30 s stall was really waited out.
- Result: p50, p99 and max are all `200.0` ms, with a wall time of 0.016 s. It gave the same result with 16
  CPU-spinning processes running alongside (load average 3.0), and 3 of 3 runs alone.

## 2. T14 `test_jrn20_q3_q8_poison_entity_does_not_hold_up_2000_healthy_events`
Its wall-clock lag can't be virtualised, because a real worker process is measured. It was already `load_isolated`
with the quiet-mongod wait (T15-R2), and it failed in T17-R1 run 2 at a pooled p95 of 5.06 s (run p95s
5.29 / 4.0 / 4.54). Before each surge it now also does two things:
- **Calm-machine wait** (`_calm`): it waits until the machine is under 25% CPU busy for 3 samples of 0.5 s in a row,
  read from `/proc/stat` (timeout 60 s, then it goes ahead and reports the wait). The quiet-mongod wait sees only the
  database.
- **Worker-readiness wait** (`_ready`): it waits until the spawned worker holds a lease (`events_leases.holder` ends
  in its pid), instead of assuming it is up after a fixed 2 s.
  - The surge still starts 2 s after the worker comes up, as in the scenario accepted since T14. The poison rows
    are already being consumed.
  - A slow interpreter start now waits instead of being counted as lag.
  - The surge starting at readiness (0.35 s) was tried and rejected, because it changes the scenario.
- The summary reports `calm_wait_s` and `worker_ready_s` beside `quiet_wait_s`.
- Alone, twice: pooled p95 4.20 s and 4.10 s. Every run: calm in 1.5 s, worker ready in 0.35–0.40 s.

## 3. The sweep of wall-clock thresholds
I listed every assertion on p50/p95/p99, `*_ms`, lag, elapsed or delta in a test file (`grep`, then an AST pass to
find the enclosing test and its markers).

**Already `load_isolated` (8):** T14 P2 Q-3 (above), T14 P3 sign-in p95, T15 P1 Q-9, T16 P5 Q-8 (3 parametrised),
e1 T14 JRN-17, e1 T14 JRN-20, Tribe 7 Q-3 (above). The T15 P5 tests carry the marker but have no matching
assertion.

**Newly marked `load_isolated` (22):**

| Test | Threshold |
|---|---|
| `e1_tests/test_tscheck_t11_budgets.py::test_saturate_protected_priority_stays_fast` | shed < 500 ms |
| `e1_tests/test_tscheck_t16_jrn55_slow.py::test_live_slow_upload_isolation` | sign-in p95 delta ≤ 20 ms |
| `modules/identity/tests/test_sessions.py::test_q5_verify_to_session_p95` | p95 ≤ 300 ms |
| `modules/identity/tests/test_signout.py::test_sign_out_refuses_requests_closes_socket_and_keeps_other_devices` | request < 1 s, socket < 5 s |
| `tests/test_t9_p1_devices.py::test_q2_device_list_p95_with_20_sessions` | p95 < 300 ms |
| `tests/test_tribe5_flags_api.py::test_p95_latency` | p95 < 600 ms |
| `tests/test_t11_p3_budgets.py::test_jrn7_q4_q5_protected_saturated_sheds_at_once_priority_stays_fast` | p95 < 500 ms |
| `tests/test_t11_r2_repairs.py::test_slow_bodies_hold_no_slot_and_end_with_408` | p95 < 200 ms |
| `tests/test_t13_p1_outbox.py::test_jrn2_paused_workers_keep_50_pending_then_deliver_all_once` | lag < 5 s |
| `tests/test_t13_p3_leases.py::test_jrn8_paused_worker_moves_nothing_then_resume_delivers` | resume < 5 s |
| `tests/test_t14_p1_replay.py::test_q5_q8_jrn17_replay_of_10000_keeps_sign_in_p95_and_live_lag` | p95 deltas, live lag |
| `tests/test_t15_p1_contracts.py::test_q8_validation_adds_well_under_2ms_per_event` | p95 < 2 ms |
| `tests/test_t15_p2_exports.py::test_export_budget_leaves_sign_in_p95_unaffected` | sign-in p95, rows/s |
| `tests/test_t15_p3_adapters.py::test_q8_adapter_plus_validation_per_event` | p95 < 2 ms |
| `tests/test_t15_p4_lineage.py::test_jrn40_lineage_for_a_type_is_generated_and_holds_no_values` | max < 5 s |
| `tests/test_t15_p6_versions.py::test_q8_adoption_adds_no_measurable_cost_and_writes_once_per_minute` | p95 < 2 ms, Δ < 0.05 ms |
| `tests/test_t16_p1_uploads.py::test_q6_reserve_upload_pin_2mb_30_runs` | p95 < 3000 ms |
| `tests/test_t16_p1_uploads.py::test_jrn55_slow_uploads_use_their_own_budget_and_sign_in_p95_holds` | Δ ≤ 20 ms |
| `tests/test_t16_p2_reads.py::test_q7_grant_and_first_byte_2mb_30_runs` | p95 < 800 ms |
| `tests/test_t16_p2_reads.py::test_media_surge_sheds_in_its_own_pool_and_text_keeps_its_p95` | text p95 delta |
| `tests/test_t16_p4_usage.py::test_a_storage_pause_or_cap_never_slows_text_or_sign_in` | Δ ≤ 20 ms |
| `tests/test_t17_p1_policy_profile.py::test_q7_decide_p95_microseconds` | p95 ≤ 500 µs |

**Matched but not timing, so left as they are (5):** e1 T10 health, e1 T10 rerun, T10 P2 backfill, T10 R1 rerun
(these assert the `probe_latency_ms` *signal name* and a `budget_ms` of 0, which is deterministic), and e1 T13
JRN-8 (it asserts the `commit_to_send_p95` *key* is present).

Ten files gained `import pytest` for the marker. `-m load_isolated` now collects 35 tests (of 894).

## 4. Three full suites in a row
The three suites ran back to back (`python -m pytest -q -p no:cacheprovider` from `backend/`, the configured
`-n 2 --dist loadscope`) on the final tree, R2 plus R3. Nothing else ran beside them, and no backend file changed
during them, so the preview API had 0 `--reload` restarts.

| Run | Result | Duration |
|---|---|---|
| 1 | `893 passed, 6 skipped, 273 warnings`, exit 0 | 869.88 s (14:29) |
| 2 | `893 passed, 6 skipped, 273 warnings`, exit 0 | 882.91 s (14:42) |
| 3 | `893 passed, 6 skipped, 273 warnings`, exit 0 | 888.70 s (14:48) |

The 30 isolated tests cost about 10–25 s per suite against T17-R1 (862 s).

**An earlier attempt was discarded:** 3 failed, 885 passed. It was started before R3, and two things happened
during it:
- The web tester wrote `e1_tests/test_tscheck_t17w_fresh_avatar.py` (04:47), so the preview API reloaded mid-run.
- T14 Q-3 failed at a pooled p95 of 5.44 s (run p95s 4.31 / 4.06 / 5.69).
- The e1 card tests failed through the `restrictions.settle` race that R3 fixes (see R3).

**Not fixed (outside R2):** uvicorn's `--reload` watches all of `backend/`, `tests/` and `e1_tests/` included, so
any test file written during a suite restarts the preview API that the ingress tests and the live worker use. The
suites have to run while nobody writes under `backend/`.

## Checks after the three suites
- API contract and events `"findings": []`, `"ok": true`. Policy gate `{"findings": []}`.
- The `routes_digest` is unchanged: `sha256:899895d9…8b42`.
- Harness `--profile read-only`: exit 0, hygiene clean (`run_20261205t055306z_192d7c.json`).
- Events `ops status`: every `paused` is false, `scopes` is `{}`, every alarm is false.
- The storage breaker is `closed` and not forced.
