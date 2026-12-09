# P001-A.PROG · Progress in percent, with anti-hallucination checks

Phase P001-A (Build). A pocket added by CLAUDE.md (the owner's progress rule of 8 Dec 2026), not by the guide (D-155).

Version 4 (9 Dec 2026): rewritten from the simplicity audit's sketch under D-165, D-166 and D-167 as narrowed by D-191. Test evidence is Node's JUnit XML, the ledger has four columns, each pocket's kind is computed, and `seed` is gone (D16: the ledger exists). `add` stays: its next user is P001-A.LINT (D-176). Red logs: `evidence/redlogs/P001-A.PROG.r7` (R1, against version 2), `P001-A.PROG.r8` (every test, against version 2 reading four columns, task T028), `P001-A.PROG.r9` (the same, after version 4's first run showed five tests too weak, task T034), `P001-A.PROG.r10` (the assertions added to R4 and R12 for two planted defects that survived, failing against version 4 with those two defects planted, task T031), `P001-A.PROG.r11` (the assertions added to R3, R4, R5, R7, R9 and R10 for seven planted defects that survived their own requirement's tests in a fast screen, failing against version 4 with those seven planted, task T035), `P001-A.PROG.r12` (R5's merge case, which at first made no merge, failing against version 4 without `--full-history`, task T036) and `P001-A.PROG.r13` (R12's mark that waits for the lock while the ledger changes, which at first caught a ledger read before the lock only by chance, failing against version 4 with that defect planted, task T037). The paused build's red log r6 was never committed and is replaced, because its tests changed. Version 3 (branch `rework-PROG3`) is replaced, not merged (D-166).

## Restatement

The owner wants one honest number every 3 hours: how much of the whole build is done, in percent.
The number comes only from `scripts/progress.py` and the ledger `plan/progress.csv`, never from memory or by hand.
A pocket counts as done only when its proof is real and committed: its commit is in this branch's history, and a code pocket's own test run (Node's JUnit XML) passed every test its spec names.
What a pocket must prove depends on its kind (code, run or document), and the script computes the kind, so nobody can pick an easier one.
Every update re-runs 3 random done code pockets in a clean checkout of HEAD; a failure moves the pocket back to `doing`, and the update says so in 6 Hinglish lines at the top of `PROGRESS.md`.

## Requirements (the system must enforce)

- **R1. The ledger.** `plan/progress.csv` has the header `id,title,status,commit` and one row per pocket, in the order read; `add` appends. The status is `todo`, `doing`, `done` or `blocked`. A pocket's paths come only from its id, and these are its own paths: the spec folder `specs/<id>/` (the spec is `specs/<id>/spec.md`; the unit is the pocket id today, D-171, D-191), the evidence folder `evidence/<id>/` with the test run in `evidence/<id>/tests/`, and its red logs `evidence/redlogs/<id>.*`. Its phase is the id's prefix (`P001-A`). No column names a path.
- **R2. The total cannot shrink.** These are refused (exit 2), each named with its id: another header or a row with another number of fields; an id that is not exactly `P<nnn>-<A|B>.<letters and digits>`; a repeated id; an unknown status; a phase with no guide file; a missing guide or prove pocket. The guide pockets are the lines `- **A.**` or `- **1A.**` before "Done means proven" in `memory/product/TRIBE-BUILD-GUIDE/phases/P<nnn>.md`; every phase has the 4 prove pockets `P<nnn>-B.1` to `P<nnn>-B.4`. `add <id> --title <title>` appends `<id>,<title>,todo,` with the title on one line, and refuses what the rules above refuse.
- **R3. The percent.** `floor(done × 10000 / total) / 100`, with two decimals, never rounded up. A pocket is done when its status is `done` and the checks of its kind pass. `status` prints `PROGRESS <p>%  (<done> / <total> pockets)   scripts/progress.py at <HH:MM> IST`, the counts with thousands separators (`3,730`), then `<id>: <problem>` for every pocket marked done that fails a check, and exits 1 when there is one. `status --json` gives `percent`, `done`, `total` and `failing` (each failing id with its problems).
- **R4. The kind is computed, never chosen (D-167).** The history is one `git log --full-history --full-diff --name-only HEAD -- evidence specs`: every commit in HEAD's history that changed `evidence/` or `specs/`, with all the files it changed.
  - code: a commit in the history changed one of the pocket's own paths and also `apps/`, `packages/`, `db/`, `scripts/` or `evidence/redlogs/` (a red log exists only for production code, D-163). Checks 1, 2 and 3 apply.
  - run: otherwise, a prove pocket (`P<nnn>-B.*`), or a pocket titled Converge, Evidence and close, or Speed and lightness, after an optional feature code. A guide pocket's title is read from the guide, so editing the ledger cannot change its kind; an added pocket's title is the ledger's. Check 1 applies, and `evidence/<id>/` must be committed and named in `reports/<phase>.md` or `gates/<phase>.md`.
  - doc: anything else. Check 1 applies to its committed document.
- **R5. Check 1, the commit is real.** The ledger's commit is the full hash of a commit in the history (one that came in through a merge included) that changed the proof path of the pocket's kind: `evidence/<id>/tests/` (code), `evidence/<id>/` (run), `specs/<id>/` or `evidence/<id>/` (doc). A ref name, a short hash, a commit outside HEAD's history or one off the proof path does not count. A shallow clone is refused (exit 2).
- **R6. Check 2, the run is saved, not described.** At HEAD, `evidence/<id>/tests/run.txt` is exactly three lines: `$ <command>`, `started <YYYY-MM-DD> <HH:MM> IST`, `exit code: 0`. The command fully matches the whitelist below; every XML file it names is committed and passes the judge. The judge reads only Node's JUnit XML: a test case whose failure body holds `AssertionError` or `ERR_ASSERTION` failed on an assertion; a failure without one (a cancelled test is one), a skipped or todo test, no test case, or a file that is not XML refuses the run.
  Whitelist (D-166, with the XML destination narrowed to the pocket's own folder):
  `(PATH=/opt/node24/bin:\$PATH )?node --test( --test-reporter=(spec|junit)| --test-reporter-destination=(stdout|evidence/<id>/tests/[\w.-]+\.xml)| --test-concurrency=\d+| --test-timeout=\d+)*( [\w-][\w.-]*(/[\w-][\w.-]*)*\.test\.m?js)+`
- **R7. Check 3, the tests match the spec.** The `## Tests` section of `specs/<id>/spec.md` names at least one test: every backticked text in its list items (an item can name more than one). Each is a passed test case, by its exact name, in the run's XML; a test that has subtests is not a test case. Every test file of the command is committed and holds no `skip`, `todo`, `only` or `expectFailure` marker (the word followed by `(` or `:`), until P001-A.LINT's ESLint rules run in CI (D-166, D-176).
- **R8. `mark <id> <status>`** sets `todo`, `doing` or `blocked` as given, and keeps the commit. It sets `done` only when the checks of the pocket's kind pass with the newest commit in the history that changed the kind's proof path, and writes that commit into the ledger. Otherwise it prints the problems, exits 1 and changes nothing. An unknown pocket or status is refused (exit 2).
- **R9. `record <id> -- <command>`** refuses (exit 2), before running anything, a pocket that is not in the ledger or a command that does not fully match the whitelist. It empties `evidence/<id>/tests/`, then runs the command with `bash -c` in the repository, in a new process group, with only `PATH` and a fresh temporary `HOME` (removed afterwards) in its environment. At the timeout (`--timeout`, 3600 s by default) it kills the whole process group, and the exit code is 124. `scripts/scan-logs.mjs` scans what the run saved, the XML (as one `.txt` copy: the scanner reads no `.xml` file): a hit, or a scanner that fails or cannot start, empties the folder again, prints nothing of the output and exits 4. Otherwise it writes `run.txt` (the command, the start time in IST, the exit code), prints the output and exits with the command's exit code.
- **R10. Check 4, the random re-check.** `update` re-runs the recorded command of 3 random done code pockets that pass checks 1 to 3 (all of them, if fewer). Each re-run gets its own `git worktree add --detach` of HEAD, with the checkout's `node_modules` linked when it has one, and `record`'s environment and timeout; the run writes its XML over the committed one. Checks 2 and 3 are applied to the re-run: exit code 0, its own XML, the spec's names, the test files. A failed re-check moves the pocket back to `doing`, and so does every pocket marked done that fails a check of its kind. The worktree is always removed.
- **R11. The update entry.** `update` puts its entry at the top of `PROGRESS.md`, before the first `## ` heading (a new file starts with `# PROGRESS`): `## <date> <time> IST`, the machine comment, and these 6 lines, which it also prints first:
  1. the `status` line, exactly;
  2. `Pichhle <h> ghante <m> min (<HH:MM> IST se): <+|-><change>% (<n> pockets)`, then `: <pockets done since>`, ` · wapas doing: <pockets no longer done>` and ` · total badla: <old> → <new>` when not empty (the first update says `Pichhle 3 ghante: yeh pehla update hai`);
  3. `Abhi chal raha: <--now>`, 4. `Atka hua: <--blocked>` (`kuch nahi` when empty), 5. `Jaanch: <n> random done pockets dobara test kiye: <passed>/<n> pass`, then ` · wapas doing: <ids>` in ledger order, 6. `Agla: <--next>` (`tay nahi` when empty).
  The text options are put on one line. Only the newest entry keeps the machine comment that the next update compares against. A comment that cannot be read is refused (exit 2) before anything is written.
- **R12. Two writers never lose a change.** `add`, `mark` and `update` hold an `flock` on `progress.lock` in git's common directory only while they re-read the ledger and write it to a unique temporary file, which `os.replace` moves into place with the ledger's mode kept. `update` moves back only rows that are still `done` when it writes, so a `mark` made during the re-check is kept and does not wait for it.

## Out of scope

- Screen goldens: D-167's rule for screen files waits for the first pocket that changes a screen (D-191); there is no code for it, and the "Changes a screen" line is gone.
- Gradle and pytest XML: they join with the first pocket that records such a run (D-191); until then the whitelist accepts only `node --test`.
- The full-suite clause of CLAUDE.md change T19 and `scripts/progress.py names <dir>` (D-168): P001-A.B version 3 brings the suite XML.
- Check 5, the independent recount at every B phase: a reviewer runs `status --json` from a clean, full clone.
- Applying CLAUDE.md changes T18 and T19 (the four-column ledger and the check text): CLAUDE.md is not this pocket's file.

## Tests

Test file: `scripts/test/p001-progress.test.mjs`.

- `R1 the ledger is id,title,status,commit and a pocket's spec and evidence are found from its id`
- `R2 a ledger that would shrink the total, repeats or bends an id, or holds an unknown status or phase is refused, and add grows it`
- `R3 the percent counts only checked done pockets and is floored to two decimals, in status and status --json`
- `R4 the kind is computed: code needs its tests, run its linked output, doc only its commit`
- `R5 check 1: a commit outside HEAD's history, a ref name, a short hash or one off the proof path does not count, and a shallow clone is refused`
- `R6 check 2: only a run whose XML passed counts; a failure without an assertion, a skip, a todo or a cancel does not`
- `R6 check 2: run.txt must hold a whitelisted command, its start time and exit code 0, with its XML committed`
- `R7 check 3: every listed test is a passed test case by exact name, in committed test files with no skip, todo, only or expectFailure marker`
- `R8 mark sets done only when the checks pass, with the newest proof commit, and other statuses as given`
- `R9 record refuses a forged command or an unknown pocket and runs nothing`
- `R9 record saves the XML and run.txt, gives the command only PATH and a fresh HOME, and refuses secrets`
- `R9 record kills the whole process group at its timeout`
- `R10 update re-runs 3 random done code pockets at HEAD and moves failures and failing checks back to doing`
- `R10 the re-check runs in a fresh worktree of HEAD with node_modules linked, and removes it`
- `R10 the re-check applies checks 2 and 3 to the re-run: a runtime skip or a hand-written XML moves the pocket back`
- `R11 update writes six lines at the top of PROGRESS.md, the status line first, with the change since the last update`
- `R11 update refuses a damaged progress comment before writing anything`
- `R12 concurrent marks are all kept, a mark waits for the lock in git's common directory, and the ledger keeps its mode`
- `R12 a mark made while update re-checks is kept, and a pocket that left done is left alone`

## How success is measured

- Red first: R1 against version 2 (`P001-A.PROG.r7`); every test against version 2 reading four columns (`P001-A.PROG.r8`, and `P001-A.PROG.r9` after five tests were corrected), each failing on an assertion of its own requirement or shown to catch a planted defect (`evidence/P001-A.PROG/mutations.txt`; `P001-A.PROG.r10` to `P001-A.PROG.r13` for the assertions added when planted defects survived).
- Green under Node 24; `scripts/progress.py` passes `mypy --strict` and ruff `ANN` and `C901`, the test file passes `tsc --strict` and ESLint (`evidence/P001-A.PROG/lint.txt`).
- Every planted defect is caught, at least one per requirement (`evidence/P001-A.PROG/mutations.txt`).
- The harness layer keeps its inherited failures and gains none (`evidence/P001-A.PROG/suite-before-harness.log`, `suite-after-harness.log`).
- `plan/progress.csv` keeps every id, title, status and commit through the move to four columns, and every guide and prove pocket is in it (`evidence/P001-A.PROG/ledger-migration.txt`).
