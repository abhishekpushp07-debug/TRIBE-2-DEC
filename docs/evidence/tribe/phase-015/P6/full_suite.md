# Tribe 15 P6 · full freeze (final tree)

The run used the supported way (`backend/TESTING.md`): `cd /app/backend && python -m pytest -q -p no:cacheprovider`.

- **Backend: 715 passed, 4 skipped, 0 failed** (623.8 s). That is 706 plus 9 new P6 tests.
- `harness --profile read-only` exits 0.
- Both contract gates return `[]`.
- `routes_digest` is unchanged: `sha256:640c1631…787fed`.
- Mobile was not changed.
- Preview after the run:
  - `paused` has all four kinds False, and `scopes` is `{}`.
  - No version is deprecated or retired. The adoption report shows `consumer:security_notice` v1,
    `consumer:security_state` v1 and `relay` v1.

## Earlier runs on the way (they do not count)
1. **One run had 2 failures.** The mongod abort (`Too many open files`) closed the connections of the two tests
   running at that moment; see `results.md`.
2. Before that, `e1_tests/test_tscheck_t10_ledger_registry.py` was updated: the discovered migrations go from 20 to
   21 (`platform_contracts.0002`). This is an e1_tests edit, with a comment.

**Flake watch (D-53):** neither `test_q3_p99_to_fallback` nor the T14 JRN-17 test failed. The `connection closed`
failure mode did recur, in two other e1 tests, and its cause is now known: mongod ran out of file descriptors.
