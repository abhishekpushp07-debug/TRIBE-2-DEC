# HANDOFF (read this first; check it against the repository, CLAUDE.md section 9)

## Where things stand (22 Dec 2026)
- The owner's order of 22 December: the vertical drama app comes first (D-236). `plan/07-drama-first.md` is the design, `plan/08-depth-plan.md` the plan (2,525 pockets, 180 parameters, mark 90), `plan/depth/pockets.csv` the ledger, `plan/depth/rulings.md` the binding decisions (D-243). `python3 plan/tools/depth.py score` says where we are; `unit VD-112` prints a builder's sheet. Everything else waits.
- Rules that never bend: the first five episodes of every drama are free (D-237); a million viewers play from the edge (D-238); nothing is public before the check on that exact file (D-240); $17,000 is the hard limit and ordinary work stops at $15,300 (D-230); the date is 4 January 2027.
- ChatGPT's 11 branches are reviewed and joined (D-242). Migrations 0008 to 0016 come from them, 0017 to 0019 are the drama catalogue, media and watch tables.
- **Not on `tribe` yet:** the joined base (`drama-p1`) and the lanes. Six files of the base changed without a red log first (`apps/api/src/drama/{feed,safety,social,studio}/index.ts`, `apps/api/src/drama/playback/play.ts`, `packages/policy/src/index.ts`), so the gate is red there and nothing of it is pushed. The way out is the owner's decision.
- The drama code lives in `apps/api/src/drama/` (one folder per lane), `apps/worker/src/media/` and `apps/worker/src/watch/`.

## The next step
1. Phases 1, 2, 3 and 5 are built in parallel lanes: catalogue, uploads, media, play, door (front door and sign-in), gate. Each lane gets one review, one fix round and one closure check, then joins `tribe`.
2. Then phases 4, 6 and 7 (feed and search, studio, safety), then 8 (Android), then 9 (load proof and launch).
3. A pocket is done when its proof runs in the suite or its number is in the ledger with the commit.

## Owner actions waiting
- Later, when we ask: an AWS account (S3 Mumbai and CloudFront), an SMS sender with DLT registration, the Play Console. See `OWNER-ACTIONS.md`. None blocks the build.

## How to work here
- Node 24: `PATH=/opt/node24/bin:$PATH` (the default is 22); pass `--test-reporter=spec`. Push: `git -c push.negotiate=true push origin tribe`.
- Before a commit: delete log lines that start `Picked up ` (the JVM's start-up banner), run `node scripts/scan-logs.mjs <files>`, grep for scratch paths and UUIDs, and run `node scripts/gate.mjs check`.
- Android: `bash scripts/p001/android-sdk.sh` (it prints the SDK terms' link; the CLI leaves an empty `/tmp/hsperfdata_<user>` and needs a writable java.io.tmpdir, R7). Java ignores `$HOME`: builds set `ANDROID_USER_HOME`, `GRADLE_USER_HOME`, `-Duser.home` and `-Djava.io.tmpdir` in scratch (D-161, D-162). No emulator here (D-157).
- Maven Central rate-limits this container; Gradle uses Google's mirror first and verifies checksums (D-158).
- Lint (D-200): `make lint-tools` once per checkout (pinned tools into `node_modules` and `.venv-lint`; it does nothing while both locks' stamps match, and it replaces a linked `node_modules` with its own `npm ci`), then `make lint` before a commit.
- Progress: `python3 scripts/progress.py status`. Every 3 hours and at a pause: `update --now --blocked --next` and commit; the owner gets only D-232's format (pockets, work done, satisfaction out of 2,000, spend).
- Books by page: `pdftotext -f N -l M <pdf> -`. Book index: `docs/books/CROSSWALK.md` (phases, features and units by page; D-192).

## Parked work
- The full platform (3,738 pockets, `plan/progress.csv`, `plan/05-builders-all.md`) stands at 27 done and waits for the owner's word. The older history of this file is in git.
