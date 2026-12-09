# HANDOFF (read this first; check it against the repository, CLAUDE.md section 9)

## Where things stand (10 Dec 2026)
- **Paused by the owner's order of the night of 9 Dec** ("अभी सिर्फ guide बनाना और कुछ मत करना"). Resume only on the owner's word.
- `GODS-PLAN.md` (D-204) is the one rulebook: 100 rules, $10,000 for the whole build from 10 Dec, Opus 5.5 as the head and Sonnet 5.5 as the hands. Read it first. `docs/GODS-PLAN.pdf` is the owner's copy.
- `tribe-2-dec`, branch `tribe`, public by the owner's choice (OA-01). Progress 0.00% (0 of 3,732 pockets verified done). Next ids: D-205, C-127.
- Unmerged work is kept in `evidence/paused-2026-12-10/` (its README says how to rebuild it): P001-A.A version 4e, PROG version 4c, I version 3f.
- `progress.py mark P001-A.D done` refuses a document pocket (no tests.txt; spec at specs/P001-A.D/); PROG version 4 decides the rule, then D is marked.

## The exact next step, when the owner says go (GODS-PLAN.md, "When work resumes")
1. Put the plan in force: edit the Annex B lines, trim CLAUDE.md, build the tools (pack builder, summary generators, mutation runner, budget code), and measure the reviewer cap. `scripts/cost-report.py` needs a price for every model in use: it prices an unknown model as Opus 5.5.
2. Run the Sonnet trials (Rule 33).
3. Finish P001's open work from the kept patches (A, PROG and I, then B version 3), and close P001.
4. P002 onward, in the order of Rule 28.

## Owner actions waiting
- OA-07 answered (8 Dec): mobile number and PIN, forgot PIN; OTP by SMS before launch, pipeline built now. OA-08 decided (D-198). Phones OA-02 and OA-03. Also OA-01, OA-04 to OA-06. See `OWNER-ACTIONS.md`.

## How to work here
- Node 24: `PATH=/opt/node24/bin:$PATH` (the default is 22); pass `--test-reporter=spec`. Push: `git -c push.negotiate=true push origin tribe`.
- Before a commit: delete log lines that start `Picked up ` (the JVM's start-up banner), run `node scripts/scan-logs.mjs <files>`, grep for scratch paths and UUIDs, and run `node scripts/gate.mjs check`.
- Android: `bash scripts/p001/android-sdk.sh`. Java ignores `$HOME`: builds set `ANDROID_USER_HOME`, `GRADLE_USER_HOME`, `-Duser.home` and `-Djava.io.tmpdir` in scratch (D-161, D-162). No emulator here (D-157).
- Maven Central rate-limits this container; Gradle uses Google's mirror first and verifies checksums (D-158).
- Progress: `python3 scripts/progress.py status`. Every 3 hours and at a pause: `update --now --blocked --next`, then paste its 6 lines unchanged.
- Books by page: `pdftotext -f N -l M <pdf> -`. Book index: `docs/books/CROSSWALK.md` (phases, features and units by page; D-192).
