# P001-A.PROG · Progress in percent, with anti-hallucination checks

Phase P001-A (Build). A pocket added by CLAUDE.md (the owner's progress rule of 8 Dec 2026), not by the guide (D-155).

Version 4c (9 Dec 2026): answers the first independent review of version 4 (50 findings; every answer is in `evidence/P001-A.PROG/review.md`, after the 68 retyped answers to the version 2 review). Version 4 was rewritten from the simplicity audit's sketch under D-165, D-166 and D-167 as narrowed by D-191: test evidence is Node's JUnit XML, the ledger has four columns, each pocket's kind is computed, and `seed` is gone (D16: the ledger exists). `add` stays: its next user is P001-A.LINT (D-176). Version 4c adds no command and no option, and removes `record --timeout`. Its one new rule for the evidence, that `record` empties the XML's `hostname` and makes its `file` paths relative, is proposed as D-NEW-1 (amends D-165). Version 3 (branch `rework-PROG3`) is replaced, not merged (D-166).

## Restatement

The owner wants one honest number every 3 hours: how much of the whole build is done, in percent.
The number comes only from `scripts/progress.py` and the ledger `plan/progress.csv`, never from memory or by hand.
A pocket counts as done when its proof is committed and passes the checks of its kind: its commit is in this branch's history, and a code pocket's own test run (Node's JUnit XML, recorded from committed code) passed every test its spec names. Known limits: an XML typed by hand, a test case deleted from a test file that stays, and code a test imports from a file git ignores are caught only by the random re-check (check 4), not by `record`, `mark` or `status` (D-166).
What a pocket must prove depends on its kind (code, run or document). The script computes the kind from the history and the committed spec, so nobody can pick an easier one.
Every update re-runs 3 random done code pockets in a clean checkout of HEAD; a failure moves the pocket back to `doing`, and the update says so in 6 Hinglish lines at the top of `PROGRESS.md`.

## Requirements (the system must enforce)

- **R1. The ledger.** `plan/progress.csv` has the header `id,title,status,commit` and one row per pocket, in the order read; `add` appends. The status is `todo`, `doing`, `done` or `blocked`. A pocket's paths come only from its id, and these are its own paths: the spec folder `specs/<id>/` (the spec is `specs/<id>/spec.md`; the unit is the pocket id today, D-171, D-191), the evidence folder `evidence/<id>/` with the test run in `evidence/<id>/tests/`, and its red logs `evidence/redlogs/<id>.*`. Its phase is the id's prefix (`P001-A`). No column names a path.
- **R2. Guide and prove pockets cannot be dropped.** These are refused (exit 2), each named: another header, or a row with another number of fields (named by its row number, the header being row 1); an id that is not exactly `P<nnn>-<A|B>.<letters and digits>`; a repeated id; an unknown status; a phase with no guide file; a missing guide or prove pocket (all by their ids). The guide pockets are the lines `- **A.**` or `- **1A.**` before "Done means proven" in `memory/product/TRIBE-BUILD-GUIDE/phases/P<nnn>.md`; every phase has the 4 prove pockets `P<nnn>-B.1` to `P<nnn>-B.4`. `add <id> --title <title>` appends `<id>,<title>,todo,` with the title on one line, and refuses what the rules above refuse. A row that `add` created can be deleted by hand, and the total then falls (answer 33 of the version 2 review, not needed under D15).
- **R3. The percent.** `floor(done × 10000 / total) / 100`, with two decimals, never rounded up. A pocket is done when its status is `done` and the checks of its kind pass. `status` prints `PROGRESS <p>%  (<done> / <total> pockets)   scripts/progress.py at <HH:MM> IST`, the counts with thousands separators (`3,730`), then `<id>: <problem>` for every pocket marked done that fails a check, and exits 1 when there is one. `status --json` gives `percent`, `done`, `total` and `failing` (each failing id with its problems).
- **R4. The kind is computed, never chosen (D-167).** The history is one `git log -z --full-history --full-diff --name-only HEAD -- evidence specs`: every commit in HEAD's history that changed `evidence/` or `specs/`, with all the files it changed, read NUL-separated so that every file name is read verbatim (Git would quote a name with a non-ASCII byte, a quote, a backslash or a control character).
  - code: a commit in the history changed one of the pocket's own paths and also `apps/`, `packages/`, `db/`, `scripts/` or `evidence/redlogs/` (a red log exists only for production code, D-163). Checks 1, 2 and 3 apply.
  - run: otherwise, a prove pocket (`P<nnn>-B.*`), or a pocket titled Converge, Evidence and close, or Speed and lightness, after an optional feature code. A guide pocket's title is read from the guide, so editing the ledger cannot change its kind; an added pocket's title is the ledger's. Check 1 applies, and `evidence/<id>/` must be committed and named in `reports/<phase>.md` or `gates/<phase>.md`.
  - code, again: otherwise, when the committed `specs/<id>/spec.md` names a test (R7), so code and spec committed apart still make a code pocket.
  - doc: anything else. Check 1 applies to its committed document.
- **R5. Check 1, the commit is real.** The ledger's commit is the full hash of a commit in the history (one that came in through a merge included) that changed the proof path of the pocket's kind: `evidence/<id>/tests/` (code), `evidence/<id>/` (run), `specs/<id>/` or `evidence/<id>/` (doc). A ref name, a short hash, a commit outside HEAD's history or one off the proof path does not count. A shallow clone is refused (exit 2).
- **R6. Check 2, the run is saved, not described.** At HEAD, `evidence/<id>/tests/run.txt` is exactly three lines: `$ <command>`, `started <YYYY-MM-DD> <HH:MM> IST`, `exit code: 0`. The command fully matches the whitelist below; every XML file it names is committed and passes the judge. The judge reads only Node's JUnit XML: a test case whose failure body holds `AssertionError` or `ERR_ASSERTION` failed on an assertion; a failure without one (a cancelled test is one), a skipped or todo test, no test case, or a file that is not XML refuses the run.
  Whitelist (D-166, with the XML destination narrowed to the pocket's own folder and the test files to `.test.mjs`, the only kind the repository has):
  `(PATH=/opt/node24/bin:\$PATH )?node --test( --test-reporter=(spec|junit)| --test-reporter-destination=(stdout|evidence/<id>/tests/[\w.-]+\.xml)| --test-concurrency=\d+| --test-timeout=\d+)*( [\w-][\w.-]*(/[\w-][\w.-]*)*\.test\.mjs)+`
- **R7. Check 3, the tests match the spec.** The `## Tests` section of `specs/<id>/spec.md` (up to the next `## ` heading) names at least one test: every backticked text in its list items (an item can name more than one). Each is a passed test case, by its exact name, in the run's XML; a test that has subtests is not a test case. Every test file of the command (each `.test.mjs` word) is committed and holds no `skip`, `todo`, `only` or `expectFailure` marker (the word followed by `(` or `:`), until P001-A.LINT's ESLint rules run in CI (D-166, D-176). Files are read whatever their bytes: a byte that is not UTF-8 is replaced, never a crash.
- **R8. `mark <id> <status>`** sets `todo`, `doing` or `blocked` as given, and keeps the commit. It sets `done` only when the checks of the pocket's kind pass with the newest commit in the history that changed the kind's proof path, and writes that commit into the ledger. Otherwise it prints the problems, exits 1 and changes nothing. An unknown pocket or status is refused (exit 2).
- **R9. `record <id> -- <command>`** refuses (exit 2), before running anything, a pocket that is not in the ledger, a command that does not fully match the whitelist, or a checkout with a change to a tracked file or an untracked file that is not ignored, outside `evidence/<id>/tests/` (so every run tests committed code). It empties `evidence/<id>/tests/`, then runs the command with `bash -c` in the repository, in a new process group, with only `PATH` and a fresh temporary `HOME` (removed afterwards) in its environment. The timeout is the script's one setting `TIMEOUT` (3600 s; no option sets it): at the timeout the whole process group is killed and the exit code is 124. Whenever the run ends, its process group is killed, so a process a test leaves behind does not outlive it; a `SIGTERM` to the script exits 143 after the same clean-up. In each XML it saved, `record` empties every `hostname="..."` and makes every `file="..."` relative to the repository (D-NEW-1); nothing else is changed. `scripts/scan-logs.mjs` then scans the run's printed output and every file the run saved, in every subfolder and whatever its bytes, as one `.txt` copy (the scanner reads no `.xml` file): a hit, or a scanner that fails or cannot start, empties the folder again, prints nothing of the output and exits 4. Otherwise it writes `run.txt` (the command, the start time in IST, the exit code), prints the output and exits with the command's exit code.
- **R10. Check 4, the random re-check.** `update` re-runs the recorded command of 3 random done code pockets that pass checks 1 to 3 (all of them, if fewer). Each re-run gets its own `git worktree add --detach` of HEAD, with the main checkout's `node_modules` (beside git's common directory) linked when it has one, and `record`'s environment, process-group clean-up and `TIMEOUT`. Before the re-run, `evidence/<id>/tests/` in that worktree is emptied, so a re-run that writes nothing cannot pass on the committed XML. Checks 2 and 3 are applied to the re-run: its exit code is 0, its own XML passes, the spec's names, the test files. A failed re-check moves the pocket back to `doing`, and so does every pocket marked done that fails a check of its kind. The worktree is always removed, also on `SIGTERM`.
- **R11. The update entry.** `update` puts its entry at the top of `PROGRESS.md`, before the first `## ` heading (a new file starts with `# PROGRESS`): `## <date> <time> IST`, the machine comment, and these 6 lines, which it also prints first:
  1. the `status` line, exactly;
  2. `Pichhle <h> ghante <m> min (<HH:MM> IST se): <+|-><change>% (<n> pockets)`, then `: <pockets done since>`, ` · wapas doing: <pockets no longer done>` and ` · total badla: <old> → <new>` when not empty (the first update says `Pichhle 3 ghante: yeh pehla update hai`);
  3. `Abhi chal raha: <--now>`, 4. `Atka hua: <--blocked>` (`kuch nahi` when empty), 5. `Jaanch: <n> random done pockets dobara test kiye: <passed>/<n> pass`, then ` · wapas doing: <ids>`: the rows this update moved back, in ledger order, 6. `Agla: <--next>` (`tay nahi` when empty).
  The text options are put on one line. Only the newest entry keeps the machine comment that the next update compares against; its `done` lists the pockets still done after the re-check. A comment that cannot be read is refused (exit 2) before anything is written: bad JSON, a missing field, an `at` that is not `<YYYY-MM-DD>T<HH:MM>` with its UTC offset, a `bp` or `total` that is not an integer, or a `done` that is not a list of ids.
- **R12. Two writers never lose a change.** `add`, `mark` and `update` hold an `flock` on `progress.lock` in git's common directory only while they re-read the ledger, check the edited rows and write them to a unique temporary file, which `os.replace` moves into place with the ledger's mode kept; a refused write leaves no temporary file. `update` moves back only rows whose status and commit are both unchanged since it read the ledger, so a `mark` made during the re-check, a new `done` included, is kept and does not wait for it.

## Assumptions

- Python 3.11 or later (`typing.assert_never`), on a POSIX system with `fcntl.flock`, process groups and `SIGTERM`.
- Node 24 is the runner: the whitelist's optional prefix puts `/opt/node24/bin` first on `PATH`, and `node` must be on `PATH` for the re-check and for the scanner.
- The repository is a full clone (a shallow one is refused) whose main checkout is the folder that holds git's common directory.
- A test does not leave the run's process group (no `setsid`, no `detached` child): the clean-up kills the group, and a process outside it is not the script's to find.
- `record` runs from a clean checkout; the orchestrator records after merging, from the main checkout (D-191).

## Out of scope

- Screen goldens: D-167's rule for screen files waits for the first pocket that changes a screen (D-191); there is no code for it, and the "Changes a screen" line is gone.
- Gradle and pytest XML (and Kotlin tests, which run under Gradle): they join with the first pocket that records such a run (D-191); until then the whitelist accepts only `node --test`.
- `.test.js` and TypeScript test files: the repository has none; each extension joins, with its own tests, with the first pocket that has such a test.
- The full-suite clause of CLAUDE.md change T19 and `scripts/progress.py names <dir>` (D-168): P001-A.B version 3 brings the suite XML. Until then a test case deleted from a test file that stays, an XML typed by hand, or code a test imports from a file git ignores (`record` refuses only changes git does not ignore) is caught only by check 4 when it picks the pocket (D-166).
- Check 5, the independent recount at every B phase: a reviewer runs `status --json` from a clean, full clone.
- Applying CLAUDE.md changes T18 and T19 (the four-column ledger and the check text): CLAUDE.md is not this pocket's file.

## Tests

Test file: `scripts/test/p001-progress.test.mjs`.

- `R1 the ledger is id,title,status,commit and a pocket's spec and evidence are found from its id`
- `R2 a ledger that drops a guide or prove pocket, repeats or bends an id, or holds an unknown status or phase is refused, and add grows it`
- `R3 the percent counts only checked done pockets and is floored to two decimals, in status and status --json`
- `R4 the kind is computed: code needs its tests, run its linked output, doc only its commit`
- `R4 a pocket whose committed spec names a test is a code pocket, even when its code and its spec were committed apart`
- `R4 the kind reads every file name verbatim: a code file with a non-ASCII name, or a commit of the spec and scripts/, makes a code pocket`
- `R5 check 1: a commit outside HEAD's history, a ref name, a short hash or one off the proof path does not count, and a shallow clone is refused`
- `R6 check 2: only a run whose XML passed counts; a failure without an assertion, a skip, a todo or a cancel does not`
- `R6 check 2: run.txt must hold a whitelisted command, its start time and exit code 0, with its XML committed`
- `R7 check 3: every listed test is a passed test case by exact name, in committed test files with no skip, todo, only or expectFailure marker`
- `R8 mark sets done only when the checks pass, with the newest proof commit, and other statuses as given`
- `R9 record refuses a forged command or an unknown pocket and runs nothing`
- `R9 record runs only committed code: a changed tracked file or an untracked file outside the pocket's tests folder is refused`
- `R9 record saves the XML and run.txt, gives the command only PATH and a fresh HOME, and refuses secrets`
- `R9 record scans every file the run saved, in any folder or encoding, and its printed output, and refuses a secret in any of them`
- `R9 record writes no machine name and only paths relative to the repository into the XML`
- `R9 record kills the whole process group at its timeout`
- `R9 no process outlives its run: a test's background process, and a record or update stopped by SIGTERM, leave nothing behind`
- `R10 update re-runs 3 random done code pockets at HEAD and moves failures and failing checks back to doing`
- `R10 the re-check runs in a fresh worktree of HEAD with the main checkout's node_modules linked, and removes it`
- `R10 the re-check's outcome is its own: a re-run that writes no XML, or outlives the timeout after writing one, moves the pocket back`
- `R10 the re-check applies checks 2 and 3 to the re-run: a runtime skip or a hand-written XML moves the pocket back`
- `R11 update writes six lines at the top of PROGRESS.md, the status line first, with the change since the last update`
- `R11 update refuses a damaged progress comment before writing anything`
- `R12 concurrent marks are all kept, a mark waits for the lock in git's common directory, and the ledger keeps its mode`
- `R12 a mark made while update re-checks is kept, a new done included, and only the rows update moved back are listed`

## How success is measured

- Red first. Version 4: R1 against version 2 (`evidence/redlogs/P001-A.PROG.r7`); every test against version 2 reading four columns (`P001-A.PROG.r8`, and `P001-A.PROG.r9` after five tests were corrected); `P001-A.PROG.r10` to `P001-A.PROG.r13` for the assertions added when planted defects survived. Version 4c, each against version 4 (85a0055) before its code changed: `r14` (R4, code and spec committed apart), `r15` (R4, names read verbatim), `r16` (R12, a new done during the re-check), `r17` (R10, a re-run that writes no XML), `r18` (R9, `.test.js` and `--timeout` refused), `r19` (R9, no process outlives its run), `r20` (R9 and R7, every saved file and the printed output scanned, any bytes read), `r21` (R9, no hostname, relative file paths), `r22` (R9, committed code only), `r23` (R2, the row named, no temporary file left), `r24` (R11, the damaged comments), `r25` (R10, the main checkout's `node_modules`). After the planted-defect run, against the final code with its defect planted: `r26` (R1, a four-field header with another name).
- Green under Node 24; `scripts/progress.py` passes `mypy --strict` and ruff `ANN` and `C901`, the test file passes `tsc --strict` and ESLint with complexity at most 10 and depth at most 3 (`evidence/P001-A.PROG/lint.txt`).
- Every planted defect is caught, at least one per requirement and every defect a review showed surviving (`evidence/P001-A.PROG/mutations.txt`).
- The harness layer keeps its inherited failures and gains none (`evidence/P001-A.PROG/suite-before-harness.log`, `suite-after-harness.log`).
- Sizes are counted both raw and after formatting at width 100 (`ruff format`, `prettier`), each count labelled (`evidence/P001-A.PROG/lint.txt`).
- `plan/progress.csv` keeps every id, title, status and commit through the move to four columns, and every guide and prove pocket is in it (`evidence/P001-A.PROG/ledger-migration.txt`).
