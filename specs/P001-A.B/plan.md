# P001-A.B · Plan (version 3)

Version 1's plan is at d6ddeb4 (`git show d6ddeb4:specs/P001-A.B/plan.md`). Version 3 has no tables, endpoints or screens. It is two small additions to proof tools, one recipe, five script lines, one retirement and two runs.

## Files

| File | Change | Task |
|---|---|---|
| `scripts/progress.py` | New `names` subcommand (R10). It shares one XML-reading helper with `judge`, whose behaviour stays the same. | T012 |
| `scripts/test/p001-progress.test.mjs` | R10's three tests. | T012 |
| `scripts/suite.mjs` | New `--junit <file>` option (R7). It adds one reporter pair to the `node --test` call, and nothing else changes. | T013 |
| `scripts/test/suite.test.mjs` | R7's suite.mjs test. | T013 |
| `package.json` | The five `test:` layer scripts get the junit pair behind `${SUITE_XML:+...}` (R7). | T014 |
| `Makefile` | The `test` recipe: picks the folder, empties it, runs the layer loop, masks the XML and writes `exit-codes.txt` (R8, R9). The `verify` line does not change. | T014 |
| `scripts/test/p001-suite-xml.test.mjs` | New file with the tests for R7's layer scripts, R8 and R9. | T014 |
| `scripts/test/test-names.json` | The new test names (T012 to T014), and the four verify-steps names removed (T015). | T012 to T015 |
| `scripts/verify-steps.mjs` and `scripts/test/p001-verify-steps.test.mjs` | Deleted (R11). | T015 |
| `evidence/P001-A.B/` | Version 1's outputs deleted (R11). New: `comm.txt` and `review.md`; `tests/` comes from `record`. | T015, T018, T019, T025 |
| `evidence/suite/<base>/` and `evidence/suite/<final>/` | R12's two runs. | T018 |
| `specs/P001-A.B/defects/` | `names.json`, `junit.json` and `make.json`. | T012 to T014 |

## Design choices (the simplest that meets the spec)
- **XML only when asked.** Node's own reporters write the XML: `--test-reporter=spec --test-reporter-destination=stdout`, then `${SUITE_XML:+--test-reporter=junit --test-reporter-destination=$SUITE_XML/<layer>.xml}`. npm runs scripts with `sh`, so the expansion splits into the two flags when `SUITE_XML` is set and into nothing when it is not. A layer run on its own therefore behaves exactly as today.
- **suite.mjs.** It spawns `node --test` itself, so the harness layer cannot take the flags from npm. `--junit <file>` adds the same pair to its `spawnSync` arguments. `SUITE_XML` is not passed down through the environment, because the harness's own tests start nested `node --test` runs.
- **The recipe.**
  - It picks the folder (`git status --porcelain` empty, so `evidence/suite/$(git rev-parse HEAD)`; otherwise `.run/suite`), then runs `rm -rf` and `mkdir -p` on it. This runs before any layer, because Node does not create a reporter's folder (exit 7, measured).
  - The loop is `for l in harness api-unit mobile-unit worker api-integration; do SUITE_XML=$d npm run -s test:$l; echo "$l $?" >> $d/exit-codes.txt; done`, inside the existing `tee .run/test-output.log` pipe. The recipe exits 1 when any line's code is not 0.
  - Masking is one `sed -i` over `$d/*.xml`, for the hostname value, `$(CURDIR)` and the temp folder, in the same words `scripts/redlog.mjs` uses.
- **names.**
  - One helper returns the parsed testcases with their enclosing testsuite names, and `judge` and `names` both call it.
  - A case passes when it has no `failure`, `error` or `skipped` child. The output is `sorted()` on `str` (code point order, which is `LC_ALL=C` order for UTF-8), with duplicates kept.
  - It carries type hints like the rest of `scripts/progress.py`.
- **The proof stays a shell line:** `LC_ALL=C comm -23 <(python3 scripts/progress.py names evidence/suite/<a>) <(python3 scripts/progress.py names evidence/suite/<b>)`.

## The two runs (R12)
- **The base:**
  - The base is the tribe commit this build branches from, after the merge of tribe that brings P001-A.CRUCIAL.
  - `git worktree add --detach <scratch>/b3-base <base>`, then `git -C <scratch>/b3-base checkout <final> -- Makefile package.json scripts/suite.mjs`, then `PATH=/opt/node24/bin:$PATH make -k -s verify` there.
  - The tree is dirty, so the XML lands in `.run/suite/`. Copy it to `evidence/suite/<base>/` and add `how.txt` with these commands.
  - Remove the worktree.
- **The final code:** `PATH=/opt/node24/bin:$PATH make -k -s verify` in the main checkout at the final code commit, with a clean tree. Commit `evidence/suite/<final>/` in the next commit.
- **Before each commit:** `node scripts/scan-logs.mjs` on a `.txt` copy of each XML, `bash scripts/secret-scan.sh`, and a grep for scratch paths and UUIDs.

## Who builds what (D-208, `plan/crucial-test.md`)
- Every build pocket here is crucial. Each changes a file the gate, make or the suite reads (kinds 8 and 11), and each path is on the list or under `evidence/` or `specs/`. So T012 to T018 and T020 are `[head]`.
- Tool scripts stay with Opus anyway (D-210).
- One pocket is truly ordinary: T023 pastes the head's exact text into `reports/P001-A.md` and `HANDOFF.md`, neither of which is listed. It is `[hands]`, a Sonnet 5.5 trial job of the kind "document edit from exact text" (Rule 33).
- B therefore offers one Sonnet trial job, not a Sonnet unit.

## Cost estimate per pocket (D-213; list prices; Opus unless marked)

| Task | Pocket | Estimate |
|---|---|---|
| T011 | Re-aim note, spec, plan and tasks (this commit) | $12 |
| T012 | `names`: tests, red log, code and defect list | $9 |
| T013 | suite.mjs `--junit`: test, red log, code and defect list | $6 |
| T014 | Recipe, layer scripts, new test file, red log and defect list | $12 |
| T015 | Retire verify-steps, the four names and v1's outputs | $3 |
| T016 | Simplify and lint pass, with the numbers for the report line | $3 |
| T017 | Three defect lists, run once at the final code | $4 |
| T018 | Two `make -k -s verify` runs, `comm.txt` and the Baseline section | $7 |
| T019 | Review: two reviewers, one per pair of lenses | $16 |
| T020 | One fix pass (blockers and majors only; $0 if there are none) | $6 |
| T021 | Fix check: one new reviewer | $6 |
| T022 | Proposals: the Lightness entry, status lines for D-168, D-178 and D-191, the report line and HANDOFF lines | $3 |
| T023 | `[hands]`: paste the report line and HANDOFF lines | $0.50 (Sonnet 5.5) |
| T024 | Register fold, gate, merge | $3 |
| T025 | `record` and `mark` | $2 |
| | **Total** | **about $92 Opus and $0.50 Sonnet** |

The stop line is twice the estimate (D-213): at $184, the head stops and re-plans. The biggest risk is a second review round on `Makefile` (kind 11).

## Risks
- **Install and build could dirty the tree.** If they change a tracked file, or leave one that is not ignored, the clean check fails and the XML goes to `.run/suite/`. T018 measures this first. A fix to `.gitignore` is a `[head]` change of its own (the file is listed).
- **The database layers fail without a database.** If `testdb` fails, `worker` and `api-integration` fail. They are listed with P001-A.E as owner, and the proof for those layers stays empty until a database runs.
- **Duration.** One `make -k -s verify` runs `npm ci` and `yarn install` and takes minutes. It runs twice in all, once per commit (D-213: long runs once).
