# P001-A.B version 3 · Re-aim note (11 and 12 Dec 2026, base tribe d6ddeb4)

**Sources:**
- the register: D-168 (`plan/02-decision-register.md:213-232`), D-170 (:248), D-177 (:374-390), D-178 (:392-406) and D-191 (:637-652);
- the 9 Dec draft of this scope;
- version 1's open points;
- the head's rulings B1 to B4 of 12 Dec on the first cut (15dec3b), which D-219 records.

Version 2 (local branch rework-B2 at 7c8d623) is reference only and is never merged (ruling X46). Lightness (D15, D16): version 3 keeps only what has a user now.

## Kept: version 3 builds it
- **The `test` recipe loops over the five layers (D-168 :227; R8).**
  - `Makefile:25` still chains them with `&&`. At version 1's baseline mobile-unit failed (`reports/P001-A.md:71`), so in `make test` the two database layers after it never run.
  - With the loop, `make -k -s verify` is the one command, and every layer runs.
- **verify-steps and version 1's R4 are retired (D-168; R11).**
  - Both files are still on tribe: `scripts/verify-steps.mjs` (116 lines) and its test (196 lines). The harness runs the test, and `scripts/test/test-names.json:260` names it.
  - Version 1's outputs that test deleted code go too: `tests.txt` (D-191 :649), `mutations.py` (a tool, D-170), `mutations.txt` (its output), `simplify.txt` (D-177 :385) and `red-map.log`.
  - `baseline/`, `install-reason.log` and `suite-after-harness.log` stay as history of what was measured on 8 Dec (ruling B1).
- **The Lightness list becomes one register entry (D-178 :401).** It is not in the register yet: `$ grep -n -i lightness plan/02-decision-register.md` finds only D-178's own lines. The text is in the proposals, with each proving pocket checked against `plan/progress.csv`, and the head folds it.
- **v1's T010 (the review, then `mark P001-A.B done`).** It is needed for the P001 close. T015 to T017 and T021 answer it, and T021 ticks it with `[overview]` (ruling B4).

## Moved to P001-A.S4's re-aim (ruling B1; D-219 amends D-168)
These are the per-layer JUnit XML in `evidence/suite/<commit>/` and its masking, `progress.py names <dir>`, and the base-and-final run with `comm -23`.
- **No current user:** S4 is the only pocket before P002 that needs a by-name proof across every layer, and a baseline taken now would be stale by the move.
- **What exists today:** no layer writes XML (`package.json:22-26`; `scripts/suite.mjs:31-32`), and `names` does not exist (`scripts/progress.py:603-620`).
- **What S4 weighs:** extending `scripts/suite.mjs` to the other layers as a SUITE follow-up, so that there is one name-proof mechanism.

## Already done by a later unit
- **The map test is out of the harness (D-178 :400):** `scripts/test/p001-repo-map.test.mjs` was deleted in 847e166 (`$ git log --diff-filter=D -- scripts/test/p001-repo-map.test.mjs`).
- **D-MAP is dropped:** D-178 records the drop itself (:402).
- **The harness is judged by name, with inherited failures named and owned:** P001-A.SUITE (`scripts/suite.mjs:51-59`, `scripts/test/test-names.json`, `scripts/test/known-red.json`). Version 3's own proof that nothing else broke uses it.
- **`record` writes Node's JUnit XML (PROG version 4, D-191 :649):** version 3 records as A and I did (`specs/P001-A.A/tasks.md` T084, `specs/P001-A.I/tasks.md` T048).
- **v1's `lint` failure in `scripts/test/p001-progress.test.mjs` is fixed:** `$ npx eslint --max-warnings 0 scripts/test/p001-progress.test.mjs scripts/test/p001-platform-facts.test.mjs` exits 0 at d6ddeb4 (Node 24, measured 11 Dec).

## Cut
- **v1's runner and both review blockers** (a step that ignores TERM; an orphan that holds the pipe: `evidence/simplicity-audit/refute-tooling/notes.txt:12-17`). They go with the runner (D-168 :231). v1's review would read deleted code, so version 3's review replaces it.
- **Any work on the map (v1's R1 to R3):** `plan/repo-map.md` stays as a plain document, untested and unedited, until S4 deletes it (D-178 :403).
- **The full-suite clause of check 3** (D-191 :646, CLAUDE.md change T19; ruling B1):
  - the merge's name proof already covers Rule 10;
  - a commit's XML can only be committed in a later commit, so "the newest full-suite XML" never holds the pocket's own tests;
  - D-219 cuts the clause until a pocket needs it.
- **A hand-written `tests.txt` or `run.txt`:** `record` writes them after the merge (T021).

## Crucial list (`plan/crucial-paths.txt`, P001-A.CRUCIAL)
- `scripts/test/test-names.json` is added by CRUCIAL's T003 (ruling B2).
- The head adds, at the merge, the new R8 test `scripts/test/p001-make-test.test.mjs`, `specs/P001-A.B/defects/` and `evidence/P001-A.B.mut-*/`, as SUITE's are listed.
