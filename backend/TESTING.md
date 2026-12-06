# Running the backend tests

## The one supported way
```
cd /app/backend && python -m pytest -q -p no:cacheprovider
```
- This one command runs everything together: `tests/`, `e1_tests/` and `modules/*/tests`.
- `pytest.ini` fixes the run at `-n 2 --dist loadscope`. Do not change `addopts`.
- For a serial run, use `-n 0`, not `-p no:xdist`.
- A subset is fine, for example `python -m pytest tests/test_t14_p3_scoped_pause.py -q -p no:cacheprovider`. It is
  still **one session**.

## The perf profile (T18-R2, D-67)
```
cd /app/backend && python -m pytest -q -p no:cacheprovider -m perf
```
- **`@pytest.mark.perf`** marks the real-time surge measurements, which the default suite leaves out (deselected
  in the root `conftest.py`):
  - `tests/test_t14_p2_dlq.py::test_jrn20_q3_q8_poison_entity_does_not_hold_up_2000_healthy_events`;
  - `tests/test_t15_p5_projection.py::test_q3_notice_lag_must_holds_beside_the_projection_consumer`;
  - `e1_tests/test_tscheck_t14_jrn20_poison_isolation.py::test_poison_entity_does_not_block_healthy_surge`;
  - `tests/test_t14_p1_replay.py::test_q5_q8_jrn17_replay_of_10000_keeps_sign_in_p95_and_live_lag`.
- Their Musts are unchanged (notice p95 < 5 s). On a shared host they measure the neighbours as much as the code,
  so they run only in this profile. They are also `load_isolated`.
- **At the release cut**, the candidate step (`python -m modules.platform_release.candidate`) runs
  `modules/platform_release/perf.py` before it builds the manifest:
  - **Calm machine:** before every pass, the 1-minute load per CPU must be at most 0.25, and no other pytest
    session may be running.
  - **Preview's workers paused (T18-R3, D-70):**
    - The gate holds the T13 pause lock (`/tmp/t13_preview_pause.lock`, D-49) for all three passes.
    - It pauses every preview worker kind with `ops pause --kind all`, operator `E1-perf-gate`, audited.
    - It resumes them in `finally`, even when a pass fails, raises or is interrupted.
    - The manifest's `perf` section records `workers_paused: true`.
    - The reason (D-69): with the workers paused, JRN-20 had 18/18 clean surges, against 1 stalled surge in 3
      unpaused. Mongo checkpoints were ruled out (all ≤0.25 s).
  - **T15 P5 Q-3** has an unmeasured warm-up surge, as JRN-20 has (D-64, D-70). It is reported as
    `warmup_p95_s`.
  - **3 passes of `-m perf`,** one after another, and all 3 must be green.
  - **Otherwise the cut is refused** (exit 2). The result goes into the manifest under `perf`.
  - Run the gate on its own with `python -m modules.platform_release.perf`.
- A new real-time surge test of the same kind (thousands of events through the live worker against a wall-clock
  Must) gets `perf` as well as `load_isolated`.

## One session at a time
- All the suites share one preview backend and one MongoDB. The root `conftest.py` therefore allows only one backend
  pytest session at a time.
- A second session started alongside, for example `pytest tests` in one shell and `pytest e1_tests` in another,
  stops at once. It exits with code 4 and the message `another backend pytest session is already running …`.
- A run started from inside a session, such as the release rehearsal's, is allowed.

## The quiet-database lock (`tests/harness/quiet_db.py`)
- **Every test holds the lock shared**, so tests still run side by side on the 2 workers.
- **`@pytest.mark.preview_quiet`:** the test holds the lock exclusive, so no other test runs anywhere while it
  does. Used by `e1_tests/test_tscheck_t10_flag_gate.py`, whose before/after check of the real flags' audit count
  must not see another module's flag write.
- **`@pytest.mark.quiet_db_subprocess`:** the test holds no lock, because the subprocess it starts takes the
  exclusive lock itself. `tests/harness/run.py` always does this, which is what makes `db.writes_confined`
  deterministic. Used by:
  - `tests/harness/test_runner.py` (the whole module);
  - `e1_tests/test_tscheck_t10_regress.py::test_harness_read_only_exit_0`;
  - `e1_tests/test_tscheck_t13_jrn10_regression.py::test_contract_check_zero_findings_and_harness`;
  - `modules/platform_export/tests/test_export.py::test_harness_unchanged`.
- A new test that starts the harness must carry `quiet_db_subprocess`. If it doesn't, the harness child fails after
  600 s with a message that names the marker, instead of hanging.
- Exclusive takers queue at a turnstile, so a stream of shared takers can't starve them.

## Shared preview pauses (D-49)
- A test that pauses the shared preview workers does so through `e1_tests/t13.py`. `pause()` holds an
  inter-process lock until `resume()`.
- It resumes in `finally`, and preview must be unpaused at the end of every run:
  `python -m modules.platform_events.ops status` should show `paused` all `false` and `scopes` `{}`.
