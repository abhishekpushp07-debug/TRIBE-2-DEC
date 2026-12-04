# Tribe 15 P1 · full freeze (final tree)

The run used the supported way (`backend/TESTING.md`): `cd /app/backend && python -m pytest -q -p no:cacheprovider`
(`-n 2 --dist loadscope`).

- **Backend: 681 passed, 4 skipped, 0 failed** (531.7 s). That is 674 plus 7 new P1 tests.
- `harness --profile read-only` exits 0.
- `contract.gate()` returns `[]`. It now includes the event gate.
- `routes_digest` is unchanged: `sha256:640c1631…787fed`.
- Mobile: 40 / 40, `tsc` 0, eslint 0.
- Preview after the run:
  - `paused` is `relay` False, `security_notice` False, `replay` False.
  - `scopes` is `{}`.

## Earlier runs on the way
Neither counts as clean.

1. **Run 1 had 2 failures.**
   - `e1_tests/test_tscheck_t13_jrn3_kill9_relay.py`: its fixture built owner IDs as `acc_tscheck<hex8>`, which is
     not a real owner ID (`acc_` + ULID). The registry dead-lettered those events as `contract_violation`, so the
     crash points were never reached.
     - The fixture now uses real-shaped IDs. No assertion changed.
     - This is an `e1_tests` fixture edit, outside the REQ-56 path list. It is reported as a deviation.
   - `modules/integrations/tests/test_client.py::test_q3_p99_to_fallback` (Tribe 7): a timing assertion, 247 ms
     against 220 ms, under load. It passes on its own.
2. **Run 2 had 1 failure.** `e1_tests/test_tscheck_t14_jrn17_replay_budget.py` hit a MongoDB `OSError: connection
   closed` mid-test. It passes on its own.
