# P001-A.PROG · Progress in percent, with anti-hallucination checks

Phase P001-A (Build). A pocket added by CLAUDE.md (the owner's progress rule of 8 Dec 2026), not by the guide (D-155).
Changes a screen: no

Version 2 (8 Dec 2026): check 2 and check 3 also read node's TAP output (Node 22 prints TAP when its output is not a terminal), a warning in TAP counts, and the script went through the simplify pass. Red logs: `evidence/redlogs/P001-A.PROG.r2` (TAP summary and pass lines) and `P001-A.PROG.r3` (a warning in TAP).

## Restatement

The owner wants one honest number: how much of the whole build is done, in percent, every 3 hours.
The number must come from a script and a ledger, never from memory, and a pocket may count as done only when its proof is real.

**A person (the owner, or a reviewer) can:**
- read the latest percent, what changed, what is running, what is stuck and what is next, at the top of `PROGRESS.md`;
- run one command and get the same percent again;
- see, for every pocket claimed done, whether its commit, its saved test run and its named tests are real.

## Requirements (the system must enforce)

- **R1. The ledger.** `plan/progress.csv` has one row per pocket: `id, phase, title, status, commit, evidence`; status is `todo`, `doing`, `done` or `blocked`. `seed` adds a row for every build pocket in `memory/product/TRIBE-BUILD-GUIDE/phases/` (lines `- **A.**` or `- **1A.**` before "Done means proven") and 4 prove pockets per B phase (benchmark run, design gate, independent review, device regression). It never removes or rewrites a row. `add` adds a pocket that a converge step found.
- **R2. The percent.** `floor(done × 10000 / total) / 100`, printed with two decimals: never rounded up. Only pockets that pass checks 1 to 3 count as done.
- **R3. The total cannot shrink.** A ledger that lacks a guide or prove pocket, repeats an id, or has an unknown status is refused.
- **R4. Check 1, the commit is real.** The ledger's commit exists, is in the current branch's history, and touches the pocket's own folders (`evidence/<id>/`, `specs/<id>-*/` or `previews/<id>/`).
- **R5. Check 2, the evidence is saved.** `evidence/<id>/tests.txt`, as committed at HEAD, starts with `$ <command>`, ends with `exit code: 0`, and shows a pass, with no failed, skipped, todo or cancelled test, no runtime warning and no JVM `Picked up` line. Node's spec reporter and its TAP output are both read (in TAP the summary lines and warnings start with `# `); Gradle's `BUILD SUCCESSFUL` and pytest's `N passed` count as a pass. A spec that says `Changes a screen: yes` also needs committed images in `previews/<id>/`.
- **R6. Check 3, the tests match the spec.** The spec's `## Tests` section names at least one test. Every test named there exists in a committed test file, is not skipped or disabled, and passed in `tests.txt`: on its own pass line (`✔ <name> (` in the spec reporter, `ok <n> - <name>` with nothing after it in TAP).
- **R7. `mark`** refuses to set a pocket to `done` unless checks 1 to 3 pass.
- **R8. Check 4, random re-check.** `update` re-runs the saved command of 3 random done pockets. A failure moves that pocket back to `doing` and is reported. A done pocket that fails checks 1 to 3 also moves back to `doing`.
- **R9. The update.** `update` writes a 6-line Hinglish entry at the top of `PROGRESS.md` with the date and time in IST. Its first line is exactly the `status` line. It names the pockets done since the last update, and says when the total changed.
- **R10. `record`** runs a pocket's test command and saves `tests.txt`: the command, the unedited output and the exit code. The only lines left out are the JVM's `Picked up` lines (they show this machine's proxy settings; NOTES.md), and the file says so. Output with a secret or personal data (per `scripts/scan-logs.mjs`) is refused and nothing is saved.

## Out of scope

- Check 5 (the independent recount at every B phase) is done by a reviewer with `status --json` from a clean checkout. It is not automated here.
- Deciding which pockets a converge step adds. That is each pocket's own job.

## Tests

Test file: `scripts/test/p001-progress.test.mjs`.

- `R1 seed adds one row per guide pocket and four prove pockets per phase, and never changes a row`
- `R2 the percent has two decimals and is never rounded up`
- `R3 a ledger missing a guide pocket, repeating an id or holding an unknown status is refused`
- `R4 check 1: an unknown commit, or one that touches none of the pocket's folders, does not count`
- `R5 check 2: a missing tests.txt, a non-zero exit code or a skipped test does not count`
- `R5 check 2: a warning, no pass, no command line, a Picked up line or an uncommitted run does not count`
- `R5 check 2: a pocket that changes a screen needs images in previews`
- `R6 check 3: a spec-named test that is missing, skipped or absent from the run does not count`
- `R7 mark refuses done unless checks 1 to 3 pass`
- `R8 update re-runs done pockets and moves a failing one back to doing`
- `R9 update puts a six-line entry with IST time at the top of PROGRESS.md and reports a changed total`
- `R10 record keeps the command, the output and the exit code, drops only Picked up lines, and refuses secrets`

## How success is measured

- The tests above are red before `scripts/progress.py` exists, and green after. Version 2's new cases are red first where the script lacked the behaviour (`P001-A.PROG.r2`, `P001-A.PROG.r3`); the cases for behaviour it already had are shown to catch a planted defect (`evidence/P001-A.PROG/mutations.txt`).
- The tests pass under Node 22 and Node 24, with the spec reporter and with TAP.
- `python3 scripts/progress.py status` on this repository prints the real percent, and `update` writes the first entry in `PROGRESS.md`.
- The inherited harness layer keeps the same results (the same 6 failures).
