# T8-C5 · Tracked web lockfile · Results (2026-12-03)

- **Root cause (measured):** the fork commit `79580d8` tracks `frontend/yarn.lock` (D-31, 8w).
  `test_closeout.py::test_hidden_route_declarations_and_untracked_lockfile_reporting` still asserted the untracked path.
- **Production code: no change.** `candidate.lockfiles` decides per file with `git ls-files`: a tracked lockfile gets
  the SHA-256 of its committed blob, and `closeout.lockfile_reasons` checks it at the serving commit. At HEAD all 3
  lockfiles are tracked with 64-hex SHA-256 values (measured).
- **Test:** renamed to `test_hidden_route_declarations_and_tracked_web_lockfile`. It asserts
  `frontend/yarn.lock` = `{sha256: committed blob, tracked: True}` in the manifest, close-out "Released" with no
  untracked note, and `drift: lockfile frontend/yarn.lock changed` when the recorded value differs.
- **platform_release suite:** 47 passed, 0 failed (measured; before: 46 passed + this 1 failed).
- No candidate cut.
