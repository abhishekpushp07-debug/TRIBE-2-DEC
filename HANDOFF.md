# HANDOFF (read this first; check it against the repository, CLAUDE.md section 9)

## Where things stand (12 Dec 2026)
- Work resumed on the owner's word of 10 Dec (GODS-PLAN.md Annex A10). `GODS-PLAN.md` version 2 is the one rulebook (D-204, D-205): Opus 5.5 builds 28% to 32% of the code, Sonnet 5.5 the rest after its trial; every reviewer is Opus 5.5. `docs/GODS-PLAN.pdf` is the owner's copy.
- `CLAUDE.md` is the 116-line always-on core; the old text is `docs/CLAUDE-DETAIL.md`, same line numbers, so old citations resolve (D-206). Classes, live rooms and course sales are built as one separable block (D-207).
- Progress 0.42% (16 of 3,733 pockets): P001-A.PROG, P001-A.D, P001-A.I, P001-A.A, P001-A.B, P001-A.C, P001-A.E and P001-A.N are done, and P001-A.G, H, J, K, L, M, T and U are retired and counted done with no work (D-195). Next ids D-227, C-128. N chose the object store: two DigitalOcean Spaces buckets in BLR1 (D-225); the documented-read trial failed, so those reads stay with Opus (D-224). The app is dark only (D-218); the owner's 11 UI videos are in `GALAXY-GLASS.md` §12. P001-A.GP (the tools, with follow-ups F1 to F7) and P001-A.SUITE version 3 (defect lists suite 80, lint 80, rest 5) are merged. D-208 (four tags), D-210 (tool scripts stay with Opus), D-211 (a proof tool's fix check blocks only for findings normal work can cause), D-213 (adaptive reviews, smart expense) and D-214 (the band is judged on the finished build) govern the work. Unmerged P001 work is kept in `evidence/paused-2026-12-10/` (its README says how to rebuild it).
- Open follow-ups (minor, each one later pocket): P001-A.PROG T077 to T079; P001-A.SUITE's list in its card; P001-A.GP's G1 to G7 in its card; P001-A.SUITE has no ledger row yet: add it once its spec's `## Tests` names every test exactly.
- The owner paused the work on 11 Dec 02:45 IST and resumed it the same day at 15:59 IST (D-212). `gp-fu` (P001-A.GP follow-ups) and `rework-I3b` (P001-A.I) are merged; `rework-A4b` (P001-A.A version 4e) is merged with D-216 and the amended D-157, D-158, D-159, D-164 and D-169. `gp-crucial2` (P001-A.CRUCIAL, the hands boundary) is in its fourth fix pass (rulings X34 to X39), the last round under D-214; its saved copy of 11 Dec is in `evidence/paused-2026-12-11/`.

## The exact next step (GODS-PLAN.md, "When work resumes")
0. Paused by the owner on 12 Dec at 09:25 IST, to resume on Sunday 13 Dec at 13:31 IST. First restore the unmerged branches (CRUCIAL, F, O, S4) from their bundles, as `evidence/paused-2026-12-12/README.md` says; its table gives each unit's next step.
   - D-226 (13 Dec) sets the method: three check levels (Rules 63 and 69 kept for all code), the cap on every pocket (`high` in `plan/05-builders-all.csv`), one unit per phase, a budget stop at $10,000, the Sonnet trials K1 (P002-A.M, P003-A.T, P006-A.1F) and K2 (P001-A.W, Y, Z). Every brief states its pocket's level, builder and cap. Follow-up FU-D226-GP: GODS-PLAN.md version 4 and its PDF before P002.
   - The whole build's plan is `plan/05-builders-all.md` (every row in `plan/05-builders-all.csv`, the owner's workbook `plan/05-builders-all.xlsx`): minimum $11,302, practical $19,662, maximum $30,795 against $8,997 left (after D-226). Rerun `python3 plan/tools/builders-plan.py --xlsx plan/05-builders-all.xlsx` after each wave.
1. Finish CRUCIAL: fix pass 5 and T003 (the gate call) are done, and T005's crucial.json run caught 294 of 294. Left: the GP-tools gate.json run, then T006 and T007, then the merge. Ordinary pockets go to Sonnet 5.5 only as trial jobs of kinds not yet failed, in this plan's order (D-214); documented reads stay with Opus (D-224).
2. Measure the reviewer turn cap and shared cached packs (Rules 42 and 44).
3. P001: A, B, C, D, E, I, N and PROG are done (I T093 and A T086 merged), and G, H, J, K, L, M, T and U are retired and counted done; the rest of P001-A follows D-195's table, S4 with D-219's name proof. E's follow-up T014 (N1, N2: rewrite a password only on SQLSTATE 28P01) is one `[head]` pocket. In a new container, run `make testdb` first (it installs 18 once, D-201, D-223); the first new container after E's merge records that run's time in `evidence/P001-A.E/new-container.txt`.
4. P002 onward, in the order of Rule 28.

## Owner actions waiting
- OA-07 answered (8 Dec): mobile number and PIN, forgot PIN; OTP by SMS before launch, pipeline built now. OA-08 decided (D-198). Phones OA-02 and OA-03. Also OA-01, OA-04 to OA-06. See `OWNER-ACTIONS.md`.

## How to work here
- Node 24: `PATH=/opt/node24/bin:$PATH` (the default is 22); pass `--test-reporter=spec`. Push: `git -c push.negotiate=true push origin tribe`.
- Before a commit: delete log lines that start `Picked up ` (the JVM's start-up banner), run `node scripts/scan-logs.mjs <files>`, grep for scratch paths and UUIDs, and run `node scripts/gate.mjs check`.
- Android: `bash scripts/p001/android-sdk.sh` (it prints the SDK terms' link; the CLI leaves an empty `/tmp/hsperfdata_<user>` and needs a writable java.io.tmpdir, R7). Java ignores `$HOME`: builds set `ANDROID_USER_HOME`, `GRADLE_USER_HOME`, `-Duser.home` and `-Djava.io.tmpdir` in scratch (D-161, D-162). No emulator here (D-157).
- Maven Central rate-limits this container; Gradle uses Google's mirror first and verifies checksums (D-158).
- Progress: `python3 scripts/progress.py status`. Every 3 hours and at a pause: `update --now --blocked --next`, then paste its 6 lines unchanged.
- Books by page: `pdftotext -f N -l M <pdf> -`. Book index: `docs/books/CROSSWALK.md` (phases, features and units by page; D-192).
