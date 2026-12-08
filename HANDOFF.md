# HANDOFF (read this first; check it against the repository, CLAUDE.md section 9)

## Where things stand (8 Dec 2026, session 1)
- `tribe-2-dec`, branch `tribe`, public by the owner's choice (OA-01). Only `tribe` is pushed; local branches die with the session.
- Simplicity audit (owner's rules 15 and 16): D-165 to D-190, conflicts C-007 to C-017, CLAUDE.md changed (`evidence/simplicity-audit/REPORT.md`, section 4).
- P001-A, no pocket done yet. Harness layer: 101 tests, 7 failures, all inherited.
  - `P001-A.A` platform facts: version 3's third review failed (`curl --version` read a curl config file); version 4, raw output (D-169), is being built on local branch `rework-A4`.
  - `P001-A.I` Android build: version 2's second review failed (1 lens of 4, 37 findings, typed by D-172); version 3 is being built on local branch `rework-I3`.
  - `P001-A.PROG`: version 4 (D-165 to D-167) is being built on local branch `rework-PROG4`. Version 3 was stopped (local branch `rework-PROG3`).
  - `P001-A.B`: version 3 next (D-168, D-178). Version 2 was stopped (local branch `rework-B2`).
  - New or pulled forward: `P001-A.LINT` (D-176), one defect runner (D-173), one scanner (D-175), gate trims (D-174).
  - `P001-A.S4` (old Emergent folders to `legacy/`): re-planned after B version 3.

## The exact next pocket
1. Merge `P001-A.PROG` version 4, A version 4 and I version 3 after reading each diff; re-record their evidence with progress.py version 4; an independent review of each (findings typed, D-172). 2. The sign-in register entry (OA-07).
3. `P001-A.LINT` (with the lint research of task 12), then B version 3, then S4.

## Owner actions waiting
- OA-07 answered (8 Dec): sign-in is a mobile number and a PIN, with forgot PIN; OTP by SMS before launch, its pipeline built now (D-185 superseded; the new entry is being written and checked). OA-08: the owner decides later. Phones OA-02 and OA-03 (every device number waits on them). Also OA-01 and OA-04 to OA-06. See `OWNER-ACTIONS.md`.

## How to work here
- Node 24: `PATH=/opt/node24/bin:$PATH` (the default is 22); pass `--test-reporter=spec`. Push: `git -c push.negotiate=true push origin tribe`.
- Before a commit: delete log lines that start `Picked up ` (the JVM's start-up banner), run `node scripts/scan-logs.mjs <files>`, grep for scratch paths and UUIDs, and run `node scripts/gate.mjs check`.
- Android SDK: `bash scripts/p001/android-sdk.sh` (9.5 s from zero). Java ignores `$HOME`, so scratch builds set `ANDROID_USER_HOME` and `-Duser.home` (D-161, D-162). There is no emulator here (D-157).
- Maven Central rate-limits this container; Gradle uses Google's mirror first and verifies checksums (D-158).
- Progress: `python3 scripts/progress.py status`. Every 3 hours: `update --now --blocked --next`, then paste its 6 lines unchanged.
- Books by page: `pdftotext -f N -l M <pdf> -`. Deep-read maps: `plan/maps/` (not tracked; an index comes with D-178).
