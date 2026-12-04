# T14-R1: two parallel-run flakes made deterministic (tests only)

Base: T14 P3 `3689a98` (D-51). No product code changed.

## Cause
1. **`e1_tests/test_tscheck_t10_flag_gate.py`** compares the real flags' audit count before and after. Under
   `-n 2 --dist loadscope`, another module could write flags in between, so the count moved.
2. **`tests/harness/test_runner.py::test_full_read_only_run`** proves `db.writes_confined`, and MongoDB `top` counts
   writes from every client.
   - `run.py` already held the exclusive `quiet_db()` lock.
   - But only a few suites took that lock around their writes. Every other test, including all of `e1_tests`, kept
     writing during the proof.

## Fix (tests only)
- **Root `conftest.py`:**
  - Every test now holds the quiet-db lock **shared**.
  - `@pytest.mark.preview_quiet` holds it **exclusive**, so no other test runs. This is used by the flag-gate test.
  - `@pytest.mark.quiet_db_subprocess` holds no lock, because the harness child takes the exclusive lock itself.
    This is used by the 4 tests or modules that start `tests/harness/run.py`.
  - No assertion was changed or weakened.
- **`tests/harness/quiet_db.py`:**
  - Shared and exclusive modes.
  - A turnstile, so an exclusive taker can't be starved.
  - Conversion in place for a process that already holds the shared lock. It lets go first, so no deadlock is
    possible.
  - Inside a session, a 600 s wait limit with a clear message, instead of a silent hang.
- **One session at a time:** a second backend pytest session (for example `tests` and `e1_tests` started
  separately) exits at once with code 4 and a message. A run nested inside a session, such as the rehearsal's, is
  allowed. This was checked: a second session started during a run printed `Exit: another backend pytest session is
  already running …`.
- **`backend/TESTING.md`** documents the one supported way to run everything:
  `cd /app/backend && python -m pytest -q -p no:cacheprovider`.

## Three full runs in a row (configured `-n 2 --dist loadscope`; includes the tester's T14 e1 suites)
| Run | Result | Time | Preview after |
|---|---|---|---|
| 1 | **674 passed, 4 skipped, 0 failed** | 525.9 s | paused all false, scopes `{}` |
| 2 | **674 passed, 4 skipped, 0 failed** | 529.0 s | paused all false, scopes `{}` |
| 3 | **674 passed, 4 skipped, 0 failed** | 529.0 s | paused all false, scopes `{}` |

## Cost
A run takes about 8.8 min, up from about 5.4 min. Exclusive tests now wait for the other worker's current test, and
nothing runs beside them.
