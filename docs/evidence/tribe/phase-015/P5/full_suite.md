# Tribe 15 P5 · full freeze (final tree)

The run used the supported way (`backend/TESTING.md`): `cd /app/backend && python -m pytest -q -p no:cacheprovider`.

- **Backend: 706 passed, 4 skipped, 0 failed** (612.2 s). That is 698 plus 8 new P5 tests.
- `harness --profile read-only` exits 0.
- Both contract gates (API, and events with direct access) return `[]`.
- `routes_digest` is unchanged: `sha256:640c1631…787fed`.
- Mobile was not changed, and `tsc` is 0.
- Preview after the run:
  - `paused` is `relay` False, `security_notice` False, `replay` False, `security_state` False.
  - `scopes` is `{}`.
- Preview projection: the rebuild dry run is equal (1,846 rows).

## Earlier run on the way (does not count)
**One full run had 1 failure,** in `e1_tests/test_tscheck_t13_jrn8_ops_cli.py`. That e1 test runs the real worker
against the preview flags, where `platform.contracts_projection` is now on, so it saw the new `security_state`
pause key, lease slot and receipts.
- Its expectations now include `security_state`.
- Its notice count now filters on `consumer: security_notice`.
- These are e1_tests edits, with comments.

**Flake watch (D-53):** neither `test_q3_p99_to_fallback` nor the T14 JRN-17 `connection closed` failure recurred.
`results.md` (deviation 6) notes one T14 Q-3 failure in an isolated run.
