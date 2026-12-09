# HANDOFF (read this first; check it against the repository, CLAUDE.md section 9)

## Where things stand (9 Dec 2026, 23:30 IST)
- `tribe-2-dec`, branch `tribe`, public by the owner's choice (OA-01). Progress 0.00% (0 of 3,731 pockets verified done); D merged but not yet markable (below).
- Rules on top: the owner's Ruby Gold Rules, the 30/70 model split and lean mode (CLAUDE.md section 12, D-199); never ask the owner (D-198).
- Merged 9 Dec: D-198 (6fdef1c), D-199 (b29ff7b), the lint lab with D-200 (463faae), pocket D with D-201, PostgreSQL 18 (3c9bed7). Next ids: D-202, C-127.
- Work branches in flight (local only until merged): `rework-A4b` at 0629576 (A version 4e), `rework-PROG4b` at dee1408 (PROG version 4c), `rework-I3b` at 40d23c4 (I version 3f). Each ends with one Opus fix round, then merges under lean mode (12.3).
- `progress.py mark P001-A.D done` refuses a document pocket (no tests.txt; spec at specs/P001-A.D/); PROG version 4 decides the rule, then D is marked.

## The exact next pocket
1. Merge A 4e, PROG 4c and I 3f when their runs finish (no blocker or major open; minors to each open-issues list); fold their proposals; re-record A, I and PROG with `record`.
2. Re-plan (lean mode): group the pockets into features; a thin working app first (sign-in, a video course, live), with the cost of each pocket measured and reported.
3. Then E (install script, PostgreSQL 18), B version 3, P001-A.LINT 1a, S4.

## Owner actions waiting
- OA-07 answered (8 Dec): mobile number and PIN, forgot PIN; OTP by SMS before launch, pipeline built now. OA-08 decided (D-198). Phones OA-02 and OA-03. Also OA-01, OA-04 to OA-06. See `OWNER-ACTIONS.md`.

## How to work here
- Node 24: `PATH=/opt/node24/bin:$PATH` (the default is 22); pass `--test-reporter=spec`. Push: `git -c push.negotiate=true push origin tribe`.
- Before a commit: delete log lines that start `Picked up ` (the JVM's start-up banner), run `node scripts/scan-logs.mjs <files>`, grep for scratch paths and UUIDs, and run `node scripts/gate.mjs check`.
- Android: `bash scripts/p001/android-sdk.sh`. Java ignores `$HOME`: builds set `ANDROID_USER_HOME`, `GRADLE_USER_HOME`, `-Duser.home` and `-Djava.io.tmpdir` in scratch (D-161, D-162). No emulator here (D-157).
- Maven Central rate-limits this container; Gradle uses Google's mirror first and verifies checksums (D-158).
- Progress: `python3 scripts/progress.py status`. Every 3 hours and at a pause: `update --now --blocked --next`, then paste its 6 lines unchanged.
- Books by page: `pdftotext -f N -l M <pdf> -`. Book index: `docs/books/CROSSWALK.md` (phases, features and units by page; D-192).
