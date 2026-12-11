# P001-A.B version 3 · Re-aim note (11 Dec 2026, base tribe d6ddeb4)

Sources: the register (D-168 `plan/02-decision-register.md:213-232`, D-170 :248, D-177 :374-390, D-178 :392-406, D-191 :637-652), the 9 Dec draft of this scope, and version 1's open points. Version 2 (local branch rework-B2 at 7c8d623) is reference only and never merged (ruling X46). Lightness (D15, D16): version 3 keeps only what P001-A.S4, a later pocket or the P001 close needs.

## Still needed: version 3 builds it
- **Every layer writes JUnit XML into `evidence/suite/<commit>/` (D-168 :227).** No layer does yet: `package.json:22-26` passes no junit reporter, `scripts/suite.mjs:31-32` gives node only the spec and events reporters, and the folder does not exist (`$ ls evidence/suite`: no such folder; D-191 :642). Needed by S4's before-and-after proof and by Rules 10 and 62 for every later pocket. Kept: R7.
- **The `test` recipe loops over the layers (D-168 :227).** `Makefile:25` still chains the five layers with `&&`. At version 1's baseline mobile-unit failed (`reports/P001-A.md:71`), so in `make test` the two database layers after it never run. Kept: R8.
- **Masking.** Node 24's junit reporter writes a `hostname` value on every testsuite, absolute `file` paths and stack traces (measured 11 Dec in a scratch folder: `$ node --test --test-reporter=junit --test-reporter-destination=out.xml x.test.mjs`). Committed files name no machine path (CLAUDE.md rule 5). Added: R9.
- **`progress.py names <dir>` (D-168 :229, D-191 :646).** There is no such subcommand (`scripts/progress.py:603-620`). `judge` (:332-350) refuses a skip or any failure without an assertion, so it cannot read a full suite with inherited failures; `names` shares its reader instead. Needed for `comm -23`. Kept: R10.
- **Retiring verify-steps and v1's R4 (D-168).** Both are still on tribe: `scripts/verify-steps.mjs` (116 lines) and its test (196 lines), which the harness runs and `scripts/test/test-names.json:260` names. Kept: R11.
- **The baseline, with every inherited failure named and owned (D-168 :230).** v1's baseline (`evidence/P001-A.B/baseline/`, at dc64176) was made by the tool being retired. `scripts/test/known-red.json` names only the harness's two failures. S4's "before" needs the base. Kept: R12.
- **The Lightness list into one register entry (D-178 :401).** It is not in the register yet (`$ grep -n -i lightness plan/02-decision-register.md` finds only D-178's own lines), and the map is deleted after S4 (:403). The entry is text only, written at the fold (T022), and each proving pocket is checked again against `plan/progress.csv`.
- **Cleaning `evidence/P001-A.B/` (D-170 :248; D-177 :385; D-191 :649: "B keeps its tests.txt until its version 3").** v1's `tests.txt`, `mutations.py` (a tool), `simplify.txt` and `baseline/` are still there, and `record` writes `tests/` in their place. Kept: R11.
- **v1's open T010 (the independent review, then `mark P001-A.B done`).** Still needed for the P001 close. T019 to T021 and T025 answer it.

## Already done by a later unit
- **The map test is out of the harness (D-178 :400):** `scripts/test/p001-repo-map.test.mjs` was deleted in 847e166 (`$ git log --diff-filter=D -- scripts/test/p001-repo-map.test.mjs`).
- **D-MAP is dropped:** D-178 records the drop itself (:402).
- **The harness layer is judged by name, and its inherited failures are named with owners:** P001-A.SUITE (`scripts/suite.mjs:51-59` with `scripts/test/test-names.json`, and `scripts/test/known-red.json`). Version 3 adds the XML beside it and changes nothing else in it.
- **`record` writes Node's JUnit XML (PROG version 4, D-191 :649):** version 3 records as A and I did (`specs/P001-A.A/tasks.md` T084, `specs/P001-A.I/tasks.md` T048).
- **v1's `lint` failure in `scripts/test/p001-progress.test.mjs` is fixed:** `$ npx eslint --max-warnings 0 scripts/test/p001-progress.test.mjs scripts/test/p001-platform-facts.test.mjs` exits 0 at d6ddeb4 (Node 24, measured 11 Dec). v1's `suite` and `scans` failures are measured again by R12's run and owned there, not chased separately.

## No longer needed: cut
- **v1's runner (R4), its timeout and process-group code, and both review blockers** (a step that ignores TERM; an orphan that holds the pipe: `evidence/simplicity-audit/refute-tooling/notes.txt:12-17`). They go with the runner (D-168 Reason, :231). v1's review (T010) would read deleted code, so version 3's review replaces it.
- **v1's R5 layout** (`verify-steps.md` and one log per step). `make -k` prints one `make: *** [...] Error N` line per failing target (D-168 :220). The per-layer XML and `exit-codes.txt` (R8) replace the table.
- **v1's 43 planted defects, its red map log and `simplify.txt`:** they test deleted code. D-177 (:385) moves the simplify numbers into the report line.
- **Any work on the map (v1's R1 to R3):** `plan/repo-map.md` stays as a plain document, untested and unedited, until S4 deletes it (D-178 :403).
- **compare-steps, a runner of our own, or an XML writer of our own** (D-168 options (a) and (b)): Node's reporters and `comm` do the job.
- **The full-suite clause of check 3 (D-191 :646, CLAUDE.md change T19): cut from version 3, pending the head's ruling.**
  - The merge's `LC_ALL=C comm -23` already proves Rule 10 by name.
  - A commit's XML can only be committed in a later commit, so "the newest full-suite XML" never holds the pocket's own tests. The clause has no design that works yet.
  - Its first user comes after P001 (D15: no code without a user). The proposal amends D-191 to name the pocket that needs it.
- **A hand-written `tests.txt` or `run.txt`:** `record` writes them after the merge (T025).

## Crucial list (`plan/crucial-paths.txt` on gp-crucial2): entries version 3 needs, for the head to add when CRUCIAL merges
- `scripts/test/test-names.json`: the suite reporter reads it (kind 8), and T012 to T015 edit it, yet the list does not hold it. A `[head]` line may name only listed paths.
- `scripts/test/p001-suite-xml.test.mjs` (new; R7 to R9), `specs/P001-A.B/defects/` and `evidence/P001-A.B.mut-*/`, like SUITE's.
- `evidence/suite/` stays unlisted. Every pocket, hands pockets included, commits the XML of its own commit, and the recipe writes only to the folder of HEAD.
