# Tribe 11 · phase-end full backend suite (run once)

`cd backend && python -m pytest -q` → **513 passed, 9 failed, 3 skipped.** All 9 failures are in tester-owned `backend/e1_tests/` (live preview probes, outside REQ-19, not edited).

| e1 test | Cause | T11? |
|---|---|---|
| `test_tscheck_t9c::test_flags_off_canonical_404` | the first protected actor budget (burst 60) answered 429 to its 144-call sweep | yes: budget raised (P3 follow-up), **now passes** |
| `test_tscheck_t10_health::test_protected_p95_during_backfill` | 400 single-actor reads hit the same budget | yes: **now passes** after the same follow-up |
| `test_tscheck_devices_list_rename::test_paging_55_sessions` | expects Tribe 9's `422` for a bad cursor; REQ-8 makes it `400 invalid_cursor` | intended contract change |
| `test_tscheck_t10_ledger_registry` (2 tests) | expect 14 migrations / no `api_idempotency` index; T11 adds the baseline `platform_api.0001_baseline_idempotency_ttl` | intended |
| `test_tscheck_t10_enums::test_unknown_age_state_not_confirmed` | expects 200 for an unknown age; T10-R2 (D-39 item 7) answers 409 `needs_age_confirmation` | no (stale since T10-R2) |
| `test_tscheck_open_socket_signout`, `test_tscheck_refresh_rotation`, `test_tscheck_signout_everywhere` | `sink failed … Too many attempts`: the email-code sink is exhausted (the per-address OTP limit, not a T11 budget) | no |

Product suites (`backend/tests/`, `backend/modules/*/tests`): all green.
