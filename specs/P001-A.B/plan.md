# P001-A.B · Plan (version 3, cut by the head's rulings B1 to B4)

Version 1's plan is at d6ddeb4 (`git show d6ddeb4:specs/P001-A.B/plan.md`). The first cut of version 3 is at 15dec3b. Version 3 has no tables, endpoints or screens: one recipe, one new test file, and one retirement.

## Files

| File | Change | Task |
|---|---|---|
| `scripts/test/p001-make-test.test.mjs` | New. R8's two tests, run against the real `Makefile` in a throwaway git repository with a stub `package.json`. | T012 |
| `Makefile` | The `test` recipe runs the five layer commands, each followed by `\|\| rc=1`, and exits with `rc` (R8). The five commands stay written out, not a `for` loop, because B of `tools.test.mjs` reads each `npm run -s test:<layer>` in the recipe (and F6 of `suite.test.mjs` reads `test:harness`). Nothing else in the file changes. | T012 |
| `specs/P001-A.B/defects/make.json` | Seven planted defects for `scripts/mutate.mjs`. | T012 |
| `scripts/test/test-names.json` | R8's two names are added (T012), and the four verify-steps names are removed (T013). | T012, T013 |
| `scripts/verify-steps.mjs` and `scripts/test/p001-verify-steps.test.mjs` | Deleted (R11). | T013 |
| `evidence/P001-A.B/` | Deleted: `tests.txt`, `mutations.py`, `mutations.txt`, `simplify.txt` and `red-map.log` (R11). New: `suite.txt`, `review.md`, and `tests/` from `record`. | T013, T014, T015, T021 |

## Design choices (the simplest that meets the spec)
- **The recipe.** It keeps today's shape: `mkdir -p .run; set -o pipefail; ( ... ) 2>&1 | tee .run/test-output.log | grep ... | tail -n 40`. Only the part inside the parentheses changes, to `rc=0; npm run -s test:harness || rc=1; ...; npm run -s test:api-integration || rc=1; exit $rc` (with `$$` in make): the five commands written out in the same order, not a `for` loop, because B of `tools.test.mjs` reads each `npm run -s test:<layer>` in the recipe and F6 of `suite.test.mjs` reads `test:harness` (the build, b6fe0ec). No new target and no new variable.
- **The test.** It copies `Makefile` alone into a temporary git repository and writes a `package.json` whose five `test:` scripts are `node -e` one-liners. Each prints its layer's name and exits with the code the test chooses. The test runs `make -s test` there and reads three things: the exit code, the order of the names in `.run/test-output.log`, and that all five names are there. It needs no build, no network and no database. The temporary folder is removed afterwards.
- **No tool code.** The by-name proof of every layer went to P001-A.S4 (D-219).

## Who builds what (D-208, `plan/crucial-test.md`)
- **`[head]`:** T011 to T014 and T016. `Makefile` and the verify-steps files are listed, and so is `scripts/test/test-names.json` once CRUCIAL's T003 adds it (ruling B2). The new test guards a kind-11 file, so the head lists it at the merge, with the defect list and its evidence.
- **`[hands]`:** one truly ordinary pocket, T019. It pastes the head's exact report line and HANDOFF lines into `reports/P001-A.md` and `HANDOFF.md`, neither of which is listed. This is a Sonnet 5.5 trial job of the kind "document edit from exact text" (Rule 33).
- **`[overview]`:** the reviews, the proposals, the fold and merge, and the record and mark.

## Cost estimate per pocket (D-213; list prices; Opus unless marked)

| Task | Pocket | Estimate |
|---|---|---|
| T011 | Re-aim, spec, plan and tasks: the first cut (15dec3b) and this one, plus the proposals | about $17 spent |
| T012 | R8: test, red log, recipe, simplify pass and defect list | $6 |
| T013 | R11: deletions, the four names and the `git grep` | $2 |
| T014 | Nothing else broke: one `node scripts/suite.mjs` run, and the defect list run once | $2 |
| T015 | Review: one reviewer, both pairs of lenses, on a small diff (ruling B5) | $4 |
| T016 | One fix pass (blockers and majors only; $0 if there are none) | $2 |
| T017 | Fix check: one new reviewer | $2.50 |
| T018 | Proposals: the report line and HANDOFF lines (D-219 and the Lightness entry are already written) | $1 |
| T019 | `[hands]`: paste the report line and HANDOFF lines | $0.30 (Sonnet 5.5) |
| T020 | Register fold, gate, merge | $2 |
| T021 | `record`, `mark`, tick T010 | $1 |
| | **Remaining (T012 to T021)** | **about $24.50 Opus and $0.30 Sonnet** |

The stop line is twice the remaining estimate (D-213): at $49, the head stops and re-plans. The biggest risk is a second review round on the recipe.

## Risks
- **The pipeline's exit code.** With `pipefail`, the recipe's exit code is the last non-zero one in the pipe. If `grep` matches no line, it exits 1 even when every layer passed. The test's stub layers print a matching `ℹ tests` line, and the "exits 0" test catches this case.
- **Nested runs.** The new test runs `make` and `npm` inside the harness's own `node --test`. `NODE_TEST_CONTEXT` must be removed from the child's environment, as `scripts/suite.mjs` does, or the stub layers would report into the parent's run.
