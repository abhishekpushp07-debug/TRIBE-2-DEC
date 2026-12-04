# Tribe 15 P3 · full freeze (final tree)

The run used the supported way (`backend/TESTING.md`): `cd /app/backend && python -m pytest -q -p no:cacheprovider`.

- **Backend: 692 passed, 4 skipped, 0 failed** (556.7 s). That is 686 plus 6 new P3 tests.
- `harness --profile read-only` exits 0.
- The API `contract.gate()` returns `[]`, and the event contract gate returns `[]`.
- `routes_digest` is unchanged: `sha256:640c1631…787fed`.
- Mobile was not changed: `tsc` 0, and `expo lint` 0 errors.
- Preview after the run:
  - `paused` is `relay` False, `security_notice` False, `replay` False.
  - `scopes` is `{}`.

## Earlier runs on the way
1. **One full run was cut off.** The tool shell's timeout killed the background session it had started, so the run
   gave no result and does not count. It was re-run detached.
2. **Flake watch (D-53):** neither `test_q3_p99_to_fallback` nor the T14 JRN-17 `connection closed` failure
   recurred.
