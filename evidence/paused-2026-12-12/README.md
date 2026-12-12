# Work paused by the owner (12 Dec 2026, 09:25 IST), resume Sunday 13 Dec, 13:31 IST

The owner asked to pause at a safe point ("Pause at right time so that nothing breaks"). Every agent stopped at a checkpoint and committed its finished work; nothing was left half-written, and no process was left running. The shared PostgreSQL 18 cluster was stopped with `pg_ctl stop -m fast`.

A reclaimed container loses local branches and the scratch folder, so they are kept here:
- the branches as git bundles: only the commits not in `tribe`, so `tribe` at 0e2d21c or later must be present;
- the head's notes, with scratch paths written `<scratch>` and the repository written `<repo>`.

Everything in `notes/` is working material, NOT a decision. The register, the specs and the review files on each branch are the record.

## Restore
From the main checkout, on `tribe`:
```
for b in gp-crucial2 f-v1 o-v1 s4; do git fetch evidence/paused-2026-12-12/bundles/$b.bundle $b:$b; done
git worktree add <scratch>/wt-crucial2 gp-crucial2   # likewise wt-F (f-v1), wt-O (o-v1), wt-S4 (s4)
make testdb   # first, in a new container (D-223)
```
`bundles/superseded.bundle` holds maps-fold, rework-B2 and rework-PROG3. Their work was merged or replaced (maps fold D-178/D-192; B version 3 a550f6c; PROG done); they are kept only so that nothing is lost.

## Where each unit stopped, and its next step

| Unit | Branch tip | Done | Next step |
|---|---|---|---|
| P001-A.CRUCIAL | gp-crucial2 7e4b47b | Tribe merged (830b790); the list gains B's entries; `crucial_ok true` (95 commits, 51 task lines); narrow check recorded (371835d); T003, the gate calls the crucial check and fails closed (447dbb3, red log r2, gate tests 72/72); T005, crucial.json 294 of 294 caught (7e4b47b) | Re-run the GP-tools gate.json defect list, which stopped at 111 of 247 with no evidence written: `node scripts/mutate.mjs specs/P001-A.GP-tools/defects/gate.json` from the worktree root, Node 24 first. Then the GP card's gate line (`notes/crucial-final-edits.py`), then `node scripts/suite.mjs`, then T006 and T007, then the merge. After the merge, the head adds E's six entries to `plan/crucial-paths.txt` (`notes/E-proposals.md`, section 5). Head ruling still open: the builder kept `scripts/verify-steps.mjs` and its test in the list, against B3 review finding 3, because B's T013 names them (23 warnings in all). |
| P001-A.F (NestJS spike) | f-v1 7f22e40 | Aim, rulings F1 to F4 and G1 to G3 (`notes/F-rulings.md`), tool commit a3c9a79, dry run passed | T003, the measuring run, on a quiet machine only (F4), then T004 onward |
| P001-A.O (LiveKit) | o-v1 d45da04 | Aim, rulings O1 to O3 (`notes/O-rulings.md`), T002 reads (sources.txt, byte-identical twice); LiveKit's own source sets the token leeway at one minute | Tick T002, then T003: write `evidence/P001-A.O/probe.mjs` and commit it alone, then dry-run R3 and the three reachability checks. The Go toolchain download, the build and R2 to R8 wait for a quiet machine (O3). |
| P001-A.S4 | s4 d4ed0ff | Work of 8 Dec | Re-aim after LINT and P005-A.U; its tasks need D-208 tags before a real merge |

## Queue after these
P001-A.P, Q, R, S, V, W, X, Y and Z, in order; P001-A.X records the storage owner pocket (D-225) and express 5.2.1 against 5.3.0 (F's ruling G1).
Follow-ups:
- E T014 (rewrite a password only on 28P01);
- FU-N1, a machine check for sources transcripts (one grep, one not-found line per fact). A new documented-read trial waits for it (D-224);
- GP-tools G1 to G7; PROG T077 to T079; C-127; hygiene.

## Notes
- `state-log-12dec.md`: the head's log for 12 Dec. Its time stamps before 09:03 ran up to 1.5 h ahead of the real clock, as it says.
- `brief-*.md`: the briefs of the running units, and the failed Sonnet trial's brief.
- `N-trial-findings.md`: the trial's seven findings, for the next trial's brief.
