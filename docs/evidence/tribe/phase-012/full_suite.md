# Tribe 12 · phase-end full backend suite (run once)

`cd backend && python -m pytest -q` → **556 passed, 5 failed, 3 skipped.**

| Test | Cause | Now |
|---|---|---|
| `tests/test_t12_p2_contract.py::test_jrn5_q3_route_sweep…` | test isolation: the sweep drives `server.app`, whose cached database clients belonged to an earlier test's closed event loop in the same worker | **fixed** (the test gives this loop fresh clients); the T12 suites pass 17/17 with `-n0` in one process |
| `tests/harness/test_runner.py::test_full_read_only_run` | `db.writes_confined` saw the parallel live `e1_tests` writing to the preview database during the run | passes alone; the read-only harness CLI exits 0 |
| `e1_tests/test_tscheck_t10_enums::test_openapi_additive_vs_t9c1` (tester-owned) | the documented 422 schema is now the RFC 9457 `Problem` (REQ-9); its own diff counts `HTTPValidationError` | intended contract change; for the tester |
| `e1_tests/test_tscheck_t11_budgets::test_saturate_protected_priority_stays_fast` (tester-owned) | holds slots with slow **bodies**. Since T11-R2 those hold no slot, so nothing is shed (held 128, expected 64); fails alone too | stale since T11-R2; for the tester |
| `e1_tests/test_tscheck_t11_r2::test_slow_bodies_dont_shed_and_408` (tester-owned) | interference from the other live tests on the shared preview server | passes alone |

Product suites (`backend/tests/`, `backend/modules/*/tests`) are green, apart from the two rows above, which pass alone.
