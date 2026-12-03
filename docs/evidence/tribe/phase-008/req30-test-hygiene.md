# Tribe 8 · REQ-30 test hygiene [2026-12-03 UTC]

- **Shared helper:** `backend/tests/worker_db.py`.
  - **`worker_db(...)`:** yields one database per xdist worker (`tribe_harness_w_<worker>`; probe tests use `tribe_probe_*_w_<worker>`). It is emptied before and after each test and never dropped.
    - Its sync client is shared across tests on the worker: a pool of 4, a polling monitor, closed when the worker exits.
  - **`install_small_app_clients()`:** gives the app modules (`platform_flags.store`, `integrations.state`, `identity.routes`, `platform_probe.routes`) one shared, lazily connecting motor client per test: a pool of 4 and one polling monitor. Before, each module got its own client with a pool of 100 and two monitors.
  - **`close_app_clients()`:** closes those clients. An autouse fixture calls it before and after every test, from the conftest files of `backend/tests` and every `modules/*/tests`.
- **Moved to the helper:** every fixture that created a database per test (`uuid`, then `drop_database`).
  - The `integrations` conftest.
  - The `platform_flags` tests `eval_guard`, `changes` and `safety_class`.
  - `platform_release` `canary`.
  - `platform_probe` `p0_tokens`.
  - `tests/test_tribe3_probe_journeys`.
  - The identity tests.
- **Leaks closed:** clients that tests dropped without closing now go through the same helper.
- **Two more problems found while measuring:**
  - **Ephemeral ports:** the pod's range is only 1024 ports (32768–33791), with no TIME_WAIT reuse. A client per test exhausted it ("Errno 99 Cannot assign requested address"). Fixed by the shared, small clients: connections created per full run went 740 → 331.
  - **Stale kill-switch cache:** the identity test app now also clears `integrations.state`'s 1 s kill-switch cache. That cache is what made `test_kill_switch_and_flag_off` flaky.
- **One assertion changed:** `test_idle_check_writes_nothing` now asserts that every collection is empty rather than that none exists. The meaning is the same on a reused database.

## Measurement: 5 consecutive full runs (`pytest -n 2`), sampled every 0.1 s
Limit: mongod soft `Max open files` = 1024. 60% = 614.

| run | result | mongod open files, peak | % of limit | Mongo connections created | TIME_WAIT sockets, peak | mongod PID |
|---|---|---|---|---|---|---|
| 1 | 328 passed | 432 | 42% | 341 | 473 | 234992 |
| 2 | 328 passed | 452 | 44% | 331 | 631 | 234992 |
| 3 | 328 passed | 432 | 42% | 333 | 659 | 234992 |
| 4 | 328 passed | 442 | 43% | 333 | 661 | 234992 |
| 5 | 328 passed | 444 | 43% | 331 | 662 | 234992 |

- **Peak:** **452 = 44%** of the limit (Must under 60%). The PID did not change, so mongod did not restart.
- **Before REQ-30** (Tribe 8 P5 evidence): the peak was 450–831, and mongod crashed once at 1024.
- **Residual risk, not part of REQ-30:**
  - Back-to-back runs leave about 660 sockets in TIME_WAIT, against the 1024-port ephemeral range. They include HTTPS calls to the preview ingress made by the live journey tests.
  - A sixth concurrent consumer could exhaust the range. Widening it is a pod setting, outside this repository.
