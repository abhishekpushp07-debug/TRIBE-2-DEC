# P001-A.PROG · Plan (version 4d)

No tables, no endpoints, no screens. One typed Python script with a CSV ledger, its node test, its evidence. Versions 1 and 2 are in git (`git show 78acc99:scripts/progress.py`), version 4 at 85a0055, version 4c at 6bb3b7d; version 3 stays on its own branch.

Skills used (CLAUDE.md D1): spec-kit (spec, plan and tasks before the work), test-driven-development (a failing test and its red log before each change), lean-context (bulk reading and checking in scripts, only results read). Where a skill and CLAUDE.md differ, CLAUDE.md wins.

## Files

| File | Change |
|---|---|
| `scripts/progress.py` | Rewritten from `evidence/simplicity-audit/cut-tooling/sketch/progress.py`: commands `add`, `status`, `mark`, `record`, `update`; `seed` goes. Typed for `mypy --strict`. |
| `scripts/test/p001-progress.test.mjs` | 33 tests (R1 to R12), each in a throwaway git repository with two small guide phases; `// @ts-check`. Version 4c adds 7 tests and changes 15, three of them renamed (R2, the node_modules test of R10, the re-check test of R12); R1 is one of the 15, changed after the planted-defect run (red log r26); R5, the run.txt test of R6, R8 and the lock test of R12 are unchanged. Version 4d adds 7 tests (PF1, PF4 to PF9) and one assertion or more for each planted defect of the fix check that survived (M2 to M12, M14 to M16), in R2, R4, R9 and R11. |
| `plan/progress.csv` | Six columns to four (`id,title,status,commit`) in the commit whose code first reads four (T027); ids, titles, statuses and commits unchanged. |
| `evidence/redlogs/P001-A.PROG.r7` to `.r34` | Red runs: r7 (R1) against version 2; r8 (all tests) and r9 (after five tests were corrected) against T027; r10 to r13 (assertions added for surviving planted defects) against version 4 with those defects planted; r14 to r25 (version 4c, one per change) against version 4; r26 (an assertion added for a surviving planted defect) against version 4c with that defect planted; r27 to r32 (version 4d, one per ruling) against version 4c; r33 and r34 (the assertions for the fix check's surviving planted defects) against version 4d with them planted. |
| `evidence/P001-A.PROG/` | `ledger-migration.txt`, `lint.txt`, `mutations.py` and `mutations.txt`, `review.md` (every review answer), `suite-before-harness.log`, `suite-after-harness.log`. Version 2's `red.log`, `simplify.txt` and `tests.txt` are gone (D-170, D-177, D-191); `tests/` is recorded from the main checkout after the merge (T033). |

## Design choices (simplest that meets the spec)

- Checks 1 to 3 read a `git worktree add --detach` of HEAD: plain file reads, and only committed files exist there. Each re-check of `update` gets its own fresh worktree, so a re-run cannot see another's files.
- One `git log --full-history --full-diff --name-only HEAD -- evidence specs` gives every commit's files: check 1, the kind and `mark`'s commit all come from it, in one git process.
- The pocket's own paths are found from the path itself: `specs/<id>/`, `evidence/<id>/` and `evidence/redlogs/<id>.`, so the kind needs one pass over the history for all pockets.
- One judge for Node's JUnit XML, with three verdicts (passed, failed on assertions, refused), a tagged union matched exhaustively; the kind is a `Literal` matched exhaustively.
- `record` and the re-check share one runner: `bash -c` with `PATH` and a fresh `HOME` only, in a new session, with the one `TIMEOUT`; the process group is killed in a `finally`, so the timeout, the end of the run and a `SIGTERM` (turned into an exit by `main`) all leave nothing behind. Its stdin is `/dev/null`: bash reads its startup files when stdin is a socket, as a parent's pipes can be. `record` refuses a checkout with uncommitted changes outside the pocket's tests folder (one `git status` with an exclude pathspec), empties two XML attributes that hold machine facts (D-NEW-1), and scans the printed output and every saved file as one `.txt` copy, because `scripts/scan-logs.mjs` reads no `.xml` file.
- The re-check empties the pocket's tests folder in its worktree before the re-run, and links `node_modules` from beside git's common directory, so `update` works the same from any worktree.
- Ledger writes: `flock` on `progress.lock` in git's common directory, held only around re-read and write; `mkstemp` in the same folder, mode copied, `os.replace`. Rows keep the order they are read in; nothing sorts the ledger.
- No option without a user: `--root` (the tests run on fixtures), `--json`, `--now`, `--blocked`, `--next`, `--title`. `mark --commit`, `update --seed` and both `--timeout` options go: the newest proof commit is always the right one, the tests need no fixed random choice, and the tests lower the module constant `TIMEOUT` by loading the script with `importlib`. `PROGRESS_NOW` fixes the clock for the tests.
