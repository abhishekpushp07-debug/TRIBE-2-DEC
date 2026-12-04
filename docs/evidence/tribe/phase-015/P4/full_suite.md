# Tribe 15 P4 · full freeze (final tree)

The run used the supported way (`backend/TESTING.md`): `cd /app/backend && python -m pytest -q -p no:cacheprovider`.

- **Backend: 698 passed, 4 skipped, 0 failed** (567.7 s). That is 692 plus 6 new P4 tests.
- `harness --profile read-only` exits 0.
- The API `contract.gate()` returns `[]`, and the event contract gate, now including direct access, returns `[]`.
- `routes_digest` is unchanged: `sha256:640c1631…787fed`.
- Mobile was not changed, and `tsc` is 0.
- Preview after the run:
  - `paused` is `relay` False, `security_notice` False, `replay` False.
  - `scopes` is `{}`.
- **Flake watch (D-53):** neither `test_q3_p99_to_fallback` nor the T14 JRN-17 `connection closed` failure
  recurred. The full run was clean on its first attempt.
