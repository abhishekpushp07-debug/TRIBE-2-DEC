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
