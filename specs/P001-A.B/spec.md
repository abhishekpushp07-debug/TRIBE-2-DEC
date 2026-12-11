# P001-A.B · Map the repository and baseline the inherited checks (version 3)

Phase P001-A (Build), pocket B. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md` pocket B ("Map the Emergent template").

Versions:
- Version 1 is on tribe: the map `plan/repo-map.md`, the runner `scripts/verify-steps.mjs`, and a baseline at dc64176. Its spec, plan and tasks are at d6ddeb4: `git show d6ddeb4:specs/P001-A.B/spec.md`.
- Version 2 was never merged (ruling X46).
- Version 3 was re-aimed on 11 Dec under D-168, D-170, D-177, D-178 and D-191. What it keeps and cuts, and why, is in `specs/P001-A.B/reaim-v3.md`.
- This file replaces version 1's spec. Check 3 of `scripts/progress.py` reads the first `## Tests` section, and version 1's tests are deleted.

## Restatement

Version 1 answered the guide's question in `plan/repo-map.md`: one row per top-level path, the six template questions, and the lightness list. That document stays as it is, untested, until P001-A.S4 deletes it (D-178). Its lightness list moves into one register entry at the fold.

Version 1's runner is retired (D-168), and `make -k -s verify` is the one command. Every test layer writes Node's own JUnit XML, and the XML is kept in git per commit under `evidence/suite/<commit>/`. `python3 scripts/progress.py names <dir>` prints the names of the tests that passed. `LC_ALL=C comm -23` of two commits' names then shows every passing test that was lost.

Version 3 builds this, runs it at its base and at its final code, and lists every inherited failure by name, each with the pocket that will fix it.

**A person (the owner, the next pocket, a reviewer) can:**
- run `make -k -s verify` once and find every layer's results, test by test, in `evidence/suite/<commit>/`, even when an earlier layer failed;
- compare two commits with one command and see exactly which passing tests were lost;
- read every inherited failure with the pocket that owns it.

## Requirements (the system must enforce)

Version 1's R1 to R3 (the map) stand as a document, with no test since 847e166. R4 and R5 are retired by R11 and R12, and R6 becomes R12's proof.

- **R7. Every layer writes JUnit XML.**
  - Each of the five layer scripts in `package.json` (`test:harness`, `test:api-unit`, `test:mobile-unit`, `test:worker`, `test:api-integration`) sends Node's spec reporter to stdout, as today.
  - When `SUITE_XML` is set, each script also sends Node's junit reporter to `$SUITE_XML/<layer>.xml`. When it is unset, the script writes no XML and runs exactly as today.
  - `test:harness` passes the file as `node scripts/suite.mjs --junit <file>`. `scripts/suite.mjs` adds the junit reporter to its own `node --test` run and changes nothing else: not its verdict, not its JSON line, not its exit code. With no `--junit`, it writes no XML.
  - No XML writer of our own.
- **R8. `make test` runs every layer.**
  - The `test` recipe of `Makefile` runs the five layers in that order, and runs each one even after an earlier one failed.
  - The whole output still goes to `.run/test-output.log`, because the `suite` and `scans` targets read it.
  - The recipe exits non-zero when any layer did.
  - Before the first layer, the recipe picks its folder. If `git status --porcelain` prints nothing, the folder is `evidence/suite/<full HEAD id>/`. Otherwise it is `.run/suite/`, and one line on stdout says that this XML is not kept.
  - The recipe empties the folder first. It then writes `exit-codes.txt` there: the commit (or `dirty`) and `node --version` on line 1, then one line per layer with its name and exit code.
- **R9. The XML names no machine.** After the layers have run, every XML in the folder is rewritten: each `hostname` value reads `<host>`, the checkout's absolute path reads `<repo>`, and the OS temp folder reads `<tmp>`, as `scripts/redlog.mjs` writes them.
- **R10. `names`.**
  - What it prints: `python3 scripts/progress.py names <dir>` prints one line for every testcase in every `*.xml` file directly in `<dir>` that has no `failure`, `error` or `skipped` child. The line joins four things with ` › `: the XML file's name, the testcase's `file`, the names of its enclosing testsuites, and its own name. A line break inside a name is written `\n`.
  - Order: lines are sorted by code point, the order that `LC_ALL=C comm` expects. Duplicates are kept.
  - Errors: a folder with no `.xml` file, or an XML file that does not parse, exits 2 with a usage line on stderr and nothing on stdout.
  - What else changes: `names` reads the XML through the same function as `judge`. `judge`'s verdicts do not change, and nothing else in `scripts/progress.py` changes: its existing tests pass unchanged.
- **R11. verify-steps is retired, and v1's outputs go.**
  - `scripts/verify-steps.mjs` and `scripts/test/p001-verify-steps.test.mjs` are deleted, and their four names leave `scripts/test/test-names.json`.
  - `git grep -l verify-steps -- Makefile package.json gate.config.json scripts` prints nothing. Records (the register, reports, specs, evidence and `plan/repo-map.md`) keep their history (D-170).
  - Version 1's outputs in `evidence/P001-A.B/` are deleted (D-170, D-177, D-191): `baseline/`, `install-reason.log`, `mutations.py`, `mutations.txt`, `red-map.log`, `simplify.txt`, `suite-after-harness.log` and `tests.txt`. `git show d6ddeb4:<path>` brings back each one.
- **R12. The baseline and the proof.**
  - At the final code: one `make -k -s verify` in the main checkout at the final code commit fills `evidence/suite/<final>/`. Add `-o testdb` when the disposable database is already running (D-168).
  - At the base: one run in a worktree of the base commit, with the final commit's `Makefile`, `package.json` and `scripts/suite.mjs` checked out in it. Its XML lands in that worktree's `.run/suite/` and is copied to `evidence/suite/<base>/`, with a `how.txt` that names the commands.
  - The proof: `LC_ALL=C comm -23` of `names` at the base and at the final commit prints the four verify-steps names. Any other line fails R12 unless `evidence/P001-A.B/comm.txt`, which holds the output, explains it with its measured cause (D-168: empty, or each name explained).
  - Inherited failures: every test that fails at the final commit is listed in the Baseline section below, by name, with the pocket (an id in `plan/progress.csv`) that will fix it. When one cause fails every test of a file or a layer, the section gives the file or layer, the count and the cause in place of the names, which are in the XML. A failure with no owning pocket is an open issue for the head.

## Out of scope
- Moving folders and deleting `plan/repo-map.md` (P001-A.S4, D-178).
- A PostgreSQL server that `testdb` can start in this container (P001-A.E, D-201).
- Fixing inherited failures.
- CI: P001-A.LINT, and the Android CI build in P006-A.1S (D-195). This corrects version 1's line, which named P001-A.S.
- The full-suite clause of check 3 (D-191, CLAUDE.md change T19): cut, pending the head's ruling (`specs/P001-A.B/reaim-v3.md`).

## Tests

Test files: R7's suite.mjs test is in `scripts/test/suite.test.mjs`. R7's layer-script test, and the tests for R8 and R9, are in the new `scripts/test/p001-suite-xml.test.mjs`. R10's tests are in `scripts/test/p001-progress.test.mjs`. Each test is red first, recorded with `node scripts/redlog.mjs record P001-A.B --covers <file> -- <command>` before its code changes. R8 and R9 run the real `Makefile` in a throwaway git repository whose stub `package.json` defines the five layers, one of which fails.

- `R7 every layer script writes Node's JUnit XML to its own file when SUITE_XML is set, and none when it is not`
- `R7 suite.mjs --junit writes the run's test cases to the file it names and changes nothing else`
- `R8 make test runs every layer after a failing one, keeps the whole output and exits non-zero`
- `R8 a clean tree keeps the XML under evidence/suite/<commit>/ with exit-codes.txt; a dirty tree writes it under .run/suite/ and says so`
- `R9 the kept XML names no host, no checkout path and no temp folder`
- `R10 names prints one sorted line per passing test case of every XML file in a folder`
- `R10 names leaves out failed, errored, skipped and todo test cases and keeps duplicates`
- `R10 names exits 2 with a usage line for a folder without XML or with XML that does not parse`

## Planted defects

Three lists for `node scripts/mutate.mjs`, in `specs/P001-A.B/defects/`. Each list runs once at the final code (D-213), and every defect must be caught.

- **`names.json`** (test command: `scripts/test/p001-progress.test.mjs`; file: `scripts/progress.py`):
  - a failed case counted as passing; an errored case counted; a skipped or todo case counted;
  - only the first XML file read; files in subfolders read too;
  - lines not sorted; duplicates dropped;
  - the suite names left out; the `file` left out; a line break in a name kept raw;
  - an empty folder exiting 0; a parse error exiting other than 2, or printing on stdout;
  - the shared reader changed so that `judge` no longer refuses a skip.
- **`junit.json`** (test command: `scripts/test/suite.test.mjs`; file: `scripts/suite.mjs`):
  - the junit reporter not added;
  - the file written somewhere other than the path given;
  - the junit reporter added even without `--junit`;
  - with `--junit`, a problem no longer sets exit 1.
- **`make.json`** (test command: `scripts/test/p001-suite-xml.test.mjs`; files: `Makefile` and `package.json`):
  - the loop stops at the first failing layer; the recipe exits 0 after a failing layer;
  - the output is not teed to `.run/test-output.log`;
  - a dirty tree still writes under `evidence/suite/`; the folder is not emptied first;
  - `exit-codes.txt` misses a layer;
  - the host, the checkout path or the temp folder is not masked (three defects);
  - for each of the five layer scripts, its junit pair is dropped or points at another layer's file (five defects);
  - a layer's spec reporter is dropped.

## Review (Rule 70 as D-213 amends it)

The pocket is crucial as a whole: kind 8 (the suite reporter, the record tool and their tests) and kind 11 (`Makefile` and `package.json`). Two Opus reviewers read the build, one for each pair of lenses:
- correctness, with a spec and fact check;
- evasion in normal work, with break it and reproduce.

Each reviewer gets the three defect lists and plants defects of its own. The findings are typed and graded (Rule 72) in `evidence/P001-A.B/review.md`, and the head rules on them. Then one fix pass follows. After it, one new Opus reviewer reads the fix diff and the code it touches: this is the fix check. A third reader runs on a lens only if the check finds a new blocker or major there. Minors go to a follow-up pocket. A finding that needs deliberate tampering with git's internals is a known limit (D-211).

## Record and mark (after the merge, from the main checkout, as A, I and PROG did)
- `python3 scripts/progress.py record P001-A.B -- PATH=/opt/node24/bin:$PATH node --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit --test-reporter-destination=evidence/P001-A.B/tests/results.xml scripts/test/p001-progress.test.mjs scripts/test/suite.test.mjs scripts/test/p001-suite-xml.test.mjs`. It writes `evidence/P001-A.B/tests/results.xml` and `run.txt`. Commit them.
- `python3 scripts/progress.py mark P001-A.B done`.

## Baseline (filled by T018)
To be filled by T018, with:
- the base commit and the final commit;
- each layer's tests, passes and failures, from `exit-codes.txt` and the XML;
- the `comm -23` output;
- every failure at the final commit, each with its owning pocket.

## How success is measured
- Each test above is red before its code changes (red logs `evidence/redlogs/P001-A.B.*`, new ids only), then green.
- Every defect of the three lists is caught.
- R12's `comm -23` prints the four verify-steps names, and every other line it prints is explained.
- At the final code, these all pass: `node scripts/gate.mjs check`, `node scripts/suite.mjs` (exit 0, with only its known-red items), `bash scripts/secret-scan.sh`, and `node scripts/scan-logs.mjs` on a `.txt` copy of each committed XML.

## Assumptions
- `testdb` cannot start PostgreSQL here: `scripts/pg-bootstrap.sh:9` installs postgresql-15, and `scripts/pg-bootstrap.sh:21` keeps its data under `/app`. If so, the two database layers fail, and R12 lists them with P001-A.E as owner.
- `make -k` keeps going and prints one line per failing target (D-168, `plan/02-decision-register.md:220`).
- Node does not create a reporter destination's folder: exit 7, measured 11 Dec. So the recipe creates the folder before the first layer.
