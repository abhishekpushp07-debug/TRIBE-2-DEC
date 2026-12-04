# Tribe 14 P3 · full freeze (final tree)

This covers JRN-29, the full regression.

- **Backend, configured `-n 2 --dist loadscope`:** **656 passed, 4 skipped, 0 failed.** That is P2's 647 plus 9 new
  P3 tests. It covers the Tribe 8–13 suites and the T13 JRN-1..JRN-10 e1 checks.
- `harness --profile read-only` exits 0.
- `contract.gate()` returns `[]`, and `routes_digest` is unchanged (`sha256:640c1631…787fed`).
- Mobile: 40 / 40, `tsc` 0, eslint 0.
- Evidence hygiene: 0 hits.
- Preview after the run:
  - `paused` is `relay` False, `security_notice` False, `replay` False.
  - `scopes` is `{}`, meaning no scoped pause on preview.

## Earlier runs on the way
1. **Hygiene hit.** One run failed on a hygiene hit in this folder's `results.md`: a privacy-results line read as a
   secret assignment. The wording was fixed. That hit also failed the 4 harness and hygiene checks that read the
   evidence.
2. **T10 index race.** The same run had a timing failure in `e1_tests/test_tscheck_t10_index.py`: the index build
   finished before its killOp. It passes on its own on this tree and on the P2 tree.
3. **Discarded run.** One run was stopped and discarded, because the working tree was briefly stashed while it ran.
   The run above was started afterwards, on the final tree.
