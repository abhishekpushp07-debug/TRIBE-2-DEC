# Tribe 15 P2 · full freeze (final tree)

The run used the supported way (`backend/TESTING.md`): `cd /app/backend && python -m pytest -q -p no:cacheprovider`.

- **Backend: 686 passed, 4 skipped, 0 failed** (546.1 s). That is 681 plus 5 new P2 tests.
- `harness --profile read-only` exits 0.
- `contract.gate()` returns `[]`, and `routes_digest` is unchanged (`sha256:640c1631…787fed`).
- Mobile: 40 / 40, `tsc` 0, eslint 0.
- Preview after the run:
  - `paused` is `relay` False, `security_notice` False, `replay` False.
  - `scopes` is `{}`.
- `backend/exports/` is gitignored (`git check-ignore` confirms it), and no export file is committed.

## Earlier runs on the way
Neither counts as clean.

1. **One run stopped at once with exit code 4.** It refused because another pytest session (a Q-9 re-check) was
   running. This is the T14-R1 one-session guard working as designed.
2. **One run had 1 failure,** in `e1_tests/test_tscheck_t10_ledger_registry.py`. That test counts the discovered
   migrations (19). The new `platform_contracts.0001` index makes 20, so the expected count was raised to 20, with a
   comment, as each earlier pocket did. This is an `e1_tests` edit.
3. **Flake watch (D-53):** neither `test_q3_p99_to_fallback` nor the T14 JRN-17 `connection closed` failure
   recurred in either run.
