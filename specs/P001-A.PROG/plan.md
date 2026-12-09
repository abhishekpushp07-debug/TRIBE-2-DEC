# P001-A.PROG · Plan (version 4)

No tables, no endpoints, no screens. One typed Python script with a CSV ledger, its node test, its evidence. Versions 1 and 2 are in git (`git show 78acc99:scripts/progress.py`); version 3 stays on its own branch.

## Files

| File | Change |
|---|---|
| `scripts/progress.py` | Rewritten from `evidence/simplicity-audit/cut-tooling/sketch/progress.py`: commands `add`, `status`, `mark`, `record`, `update`; `seed` goes. Typed for `mypy --strict`. |
| `scripts/test/p001-progress.test.mjs` | Rewritten: 19 tests (R1 to R12), each in a throwaway git repository with two small guide phases; `// @ts-check`. |
| `plan/progress.csv` | Six columns to four (`id,title,status,commit`) in the commit whose code first reads four (T027); ids, titles, statuses and commits unchanged. |
| `evidence/redlogs/P001-A.PROG.r7` to `.r11` | Red runs: r7 (R1) against version 2; r8 (all tests) and r9 (after five tests were corrected) against T027; r10 and r11 (assertions added for surviving planted defects) against version 4 with those defects planted. |
| `evidence/P001-A.PROG/` | `ledger-migration.txt`, `lint.txt`, `mutations.py` and `mutations.txt`, `suite-before-harness.log`, `suite-after-harness.log`. Version 2's `red.log` and `simplify.txt` go (D-170, D-177). `tests.txt` stays until the orchestrator records `tests/` from the main checkout after the merge and deletes it (D-165: `file=` must not hold a scratch path; D-191). |

## Design choices (simplest that meets the spec)

- Checks 1 to 3 read a `git worktree add --detach` of HEAD: plain file reads, and only committed files exist there. Each re-check of `update` gets its own fresh worktree, so a re-run cannot see another's files.
- One `git log --full-history --full-diff --name-only HEAD -- evidence specs` gives every commit's files: check 1, the kind and `mark`'s commit all come from it, in one git process.
- The pocket's own paths are found from the path itself: `specs/<id>/`, `evidence/<id>/` and `evidence/redlogs/<id>.`, so the kind needs one pass over the history for all pockets.
- One judge for Node's JUnit XML, with three verdicts (passed, failed on assertions, refused), a tagged union matched exhaustively; the kind is a `Literal` matched exhaustively.
- `record` and the re-check share one runner: `bash -c` with `PATH` and a fresh `HOME` only, in a new session, so the timeout kills the whole process group. Its stdin is `/dev/null`: bash reads its startup files when stdin is a socket, as a parent's pipes can be. `record` scans the XML, the only thing a run saves, as one `.txt` copy, because `scripts/scan-logs.mjs` reads no `.xml` file.
- Ledger writes: `flock` on `progress.lock` in git's common directory, held only around re-read and write; `mkstemp` in the same folder, mode copied, `os.replace`. Rows keep the order they are read in; nothing sorts the ledger.
- No option without a user: `--root` (the tests run on fixtures), `--timeout` (record's timeout test), `--json`, `--now`, `--blocked`, `--next`, `--title`. `mark --commit`, `update --seed` and `update --timeout` go: the newest proof commit is always the right one, and the tests need no fixed random choice. `PROGRESS_NOW` fixes the clock for the tests.
