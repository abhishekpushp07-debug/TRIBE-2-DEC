# Tribe 14 P2 · full backend suite (final tree)

**647 passed, 4 skipped, 0 failed**, using the configured `-n 2 --dist loadscope`. That is P1's 640, plus 7 new P2
tests.

Also on the final tree:
- `harness --profile read-only` exits 0.
- `contract.gate()` returns `[]`.
- `routes_digest` is unchanged.
- Mobile: 40 / 40, `tsc` 0, eslint 0 errors.
- Preview pause state after each run: `relay`, `security_notice` and `replay` are all `False`.

An earlier ad-hoc run with `-n 8 -x` failed `tests/harness/test_runner.py::test_full_read_only_run` on
`db.writes_confined`. At 8 workers, e1 tests wrote to preview during the read-only window. The test passes on its own
and under the configured `-n 2`.
