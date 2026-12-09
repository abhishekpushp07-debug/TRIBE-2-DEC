# HANDOFF (read this first; check it against the repository, CLAUDE.md section 9)

## Where things stand (8 Dec 2026, 19:51 IST: paused by the owner until usage grows)
- `tribe-2-dec`, branch `tribe`, public by the owner's choice (OA-01). Progress 0.00% (0 of 3,730 pockets done); 4 doing: A, B, I, PROG. Harness layer: 85 tests, 7 failures, all inherited.
- Simplicity audit (owner's rules 15 and 16): D-165 to D-190, C-007 to C-017, CLAUDE.md trimmed. Sign-in: OA-07 answered, D-185 superseded. Pause: D-191, D-192.
- Design (the owner's request during the pause, 8 Dec): the lucid look is D-193, written as `GALAXY-GLASS.md` §2A (liquid glass controls over the galaxy); P006 builds it.
- Resumed 9 Dec on the owner's message; target load 1 million concurrent users (D-194, metric 18).
- Stopped work is saved in `evidence/paused-2026-12-08/` (its README says how to resume each part); local branches and scratch do not survive the container.
  - `P001-A.A` version 4 (43-line raw-output script, D-169) merged at 59cdf32; evidence, review.md and its independent review remain.
  - `P001-A.I` version 3 (installer fixes) merged at 2de0b5a; the evidence clean-up patch, evidence, review.md and its review remain.
  - `P001-A.PROG` version 4 (D-165 to D-167, D-191): only spec, tests and red log r6 exist, as a patch.
  - `P001-A.B` version 3 (D-168, D-178) waits for PROG version 4; `P001-A.S4` after B; `P001-A.LINT` (D-176) from `lint-research/`.

## The exact next pocket
1. `P001-A.PROG` version 4: apply `prog4-wip.patch` on a branch from `tribe`, build test-first from `briefs/PROG4.txt`, merge, re-record A, I and PROG with `record`.
2. Finish A version 4 and I version 3 from their briefs; an independent review of each (typed findings, D-172); then `mark <id> done`.
3. Sign-in design (OA-07), then `P001-A.LINT`, B version 3, S4, the maps index (D-192).

## Owner actions waiting
- OA-07 answered (8 Dec): mobile number and PIN, forgot PIN; OTP by SMS before launch, pipeline built now. OA-08: later. Phones OA-02 and OA-03. Also OA-01, OA-04 to OA-06. See `OWNER-ACTIONS.md`.

## How to work here
- Node 24: `PATH=/opt/node24/bin:$PATH` (the default is 22); pass `--test-reporter=spec`. Push: `git -c push.negotiate=true push origin tribe`.
- Before a commit: delete log lines that start `Picked up ` (the JVM's start-up banner), run `node scripts/scan-logs.mjs <files>`, grep for scratch paths and UUIDs, and run `node scripts/gate.mjs check`.
- Android: `bash scripts/p001/android-sdk.sh`. Java ignores `$HOME`: builds set `ANDROID_USER_HOME`, `GRADLE_USER_HOME`, `-Duser.home` and `-Djava.io.tmpdir` in scratch (D-161, D-162). No emulator here (D-157).
- Maven Central rate-limits this container; Gradle uses Google's mirror first and verifies checksums (D-158).
- Progress: `python3 scripts/progress.py status`. Every 3 hours and at a pause: `update --now --blocked --next`, then paste its 6 lines unchanged.
- Books by page: `pdftotext -f N -l M <pdf> -`. Book index: `docs/books/CROSSWALK.md` (phases, features and units by page; D-192).
