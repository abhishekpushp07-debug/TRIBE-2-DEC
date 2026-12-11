# P001-A.SUITE · Tasks

- [x] T1 [overview] Save the base run (`npm ci`, no build, 7 failing items): `evidence/P001-A.SUITE/suite-before.txt`.
- [x] T2 [head] Write `scripts/test/suite.test.mjs` (R1, R2); red log `P001-A.SUITE.r1` covers `scripts/suite.mjs`.
- [x] T3 [head] Add the planted session case to `scripts/test/mobile-lint.test.mjs` (R3); red log `r2` covers `scripts/mobile-lint.mjs`.
- [x] T4 [head-band] Make `scripts/test/mobile-switch.test.mjs` read the recorded commit (R4); red log `r3` covers `legacy/tribe-21-final.json`.
- [x] T5 [head-band] Add the fallback case to `scripts/test/ui.test.mjs` (R5); red log `r4` covers `scripts/ui-runner.mjs`.
- [x] T6 [head] Run `scripts/test/planted.test.mjs` with the build and no `.run/` (R6); red log `r5` covers `Makefile` (`evidence/P001-A.SUITE/scans-before.txt`).
- [x] T7a [head] Write `scripts/suite.mjs` (R1, R2; tests and red log of T2); `scripts/test/suite.test.mjs` green.
- [x] T7b [head] Fix `scripts/mobile-lint.mjs` (R3; T3's test and red log `r2`); `scripts/test/mobile-lint.test.mjs` green.
- [x] T7c [head-band] Write `legacy/tribe-21-final.json` (R4; T4's test and red log `r3`); `scripts/test/mobile-switch.test.mjs` green.
- [x] T7d [head-band] Fix `scripts/ui-runner.mjs` (R5; T5's test and red log `r4`); `scripts/test/ui.test.mjs` green.
- [x] T7e [head] Fix `Makefile` (R6; T6's test and red log `r5`): `scans` creates `.run/`; `scripts/test/planted.test.mjs` green.
- [x] T8 [head] Read `mobile/.env` inside the preview test in `scripts/test/p007-issuer.test.mjs` (R7).
- [x] T9 [head] Two parts of `scripts/suite.mjs` had no test of their own (the build step; the guard for a failure it cannot read by name): each was taken out, its test written and run red (`r6`, `r7`), and the code put back.
- [x] T10 [head] Write `scripts/test/known-red.json` (two P007-A02 items); `node scripts/suite.mjs` exits 0; save `evidence/P001-A.SUITE/suite.txt` with paths masked.

## After the review of 10 Dec
- [x] T11 [head] F1: write the F1 tests (red log `r8`, covers `scripts/suite.mjs`, `scripts/suite-events.mjs`); write `scripts/suite-events.mjs` and judge from its events.
- [x] T12 [head] F2: write the F2 tests (`r9`, covers `scripts/suite.mjs`, `scripts/test/test-names.json`); add `--write-names` and write `scripts/test/test-names.json`.
- [x] T13 [head] F3: write the F3 tests (`r10`, covers `scripts/suite.mjs`; recorded again because the first recording also covered `known-red.json`, which existed before it); split the mobile-switch D test; add `expect` to each entry.
- [x] T14 [head] F4: write the across-files lint test (`r11`, covers `scripts/mobile-lint.mjs`); collect keys from every code file.
- [x] T15 [head] F6: write the `make test` test (`r12`, covers `package.json`); `test:harness` runs `node scripts/suite.mjs`.
- [x] T16 [head] F5: plant each defect, write its test and run it red (`r13` first failure only, `r14` no exit clause, `r15` another default browser folder), then put the code back.
- [x] T17 [overview] `node scripts/suite.mjs` exits 0 here and in a fresh clone; save `evidence/P001-A.SUITE/suite.txt` and `suite-clone.txt`. Note `scripts/rollback-legacy.sh` for P001-A.S4.

## After the fix check of c556aa8..f9bf2d0
- [x] T18 [head] G1: write the two G1 lint tests (`r16`, covers `scripts/mobile-lint.mjs`); parse with typescript, else read line by line.
- [x] T19 [head] G2, G3: write the G2 test (`r17`) and the G3 test (`r18`), both covering `scripts/suite.mjs`; fix the exit rule and make paths unique; retitle F2 and F3.
- [x] T20 [head] G4: write the vanished-file and signal tests, each red against a planted defect (`r19`, `r20`), then put the code back.
- [x] T21 [overview] Rewrite `scripts/test/test-names.json`; `node scripts/suite.mjs` exits 0 here and in a fresh clone; refresh `suite.txt` and `suite-clone.txt`.

## After the second fix check (SN1 to SN6)
- [x] T22 [head] SN1 to SN4: write `E/G/O SN1 to SN4 both readers agree …` (`r21`, covers `scripts/mobile-lint.mjs`); read `ns["NAME"]`, follow re-exports, drop comments, join wrapped statements, accept `as const`.
- [x] T23 [head] SN5: write `E/G/O SN5 …` (`r22`); read every source file and .json under the app.
- [x] T24 [head] Plant the two defects the second fix check left alive (line reader without multi-line aliases, `r23`; re-exports not followed, `r24`), see the SN1 to SN4 test fail, put the code back.
- [x] T25 [overview] SN6: the lint's limits written into the spec (no code). Rewrite `test-names.json`; refresh `suite.txt` and `suite-clone.txt`.

## Version 3: defect lists (after the merge of tribe at 3ccb6fd)
- [x] T26 [overview] Merge tribe at 3ccb6fd (the P001-A.GP tools, D-208, D-210, D-211); no conflicts; `node scripts/gate.mjs check` green; the new judge of `scripts/redlog.mjs` accepts `evidence/redlogs/P001-A.SUITE.r1.json` to `evidence/redlogs/P001-A.SUITE.r24.json`.
- [x] T27 [overview] Tag every line of `specs/P001-A.SUITE/tasks.md` under D-208 and D-210; T7 split into T7a to T7e, one pocket each.
- [x] T28 [head] V1: the test `V3 a run that prints more than a mebibyte …` in `scripts/test/suite.test.mjs` (red log `r25`, covers `scripts/suite.mjs`); the reporter sets its exit code instead of calling `process.exit()`, so a pipe gets its whole output.
- [x] T29 [head] V2 to V4: the tests `E/G/O V3 both readers agree …` (`r26`), `E/G/O V3 both readers end a { list …` (`r27`) and `E/G/O V3 both readers read secure?.set(KEY) …` (`r28`) in `scripts/test/mobile-lint.test.mjs`, each covering `scripts/mobile-lint.mjs`; fix the line reader (a key starts with tribe.session; a list ends on its } line; `?.`) and the parser (`satisfies`).
- [x] T30 [head] Killing tests for the defects the existing tests let live (written before the screening runs, and the one survivor after them), in `scripts/test/suite.test.mjs` and `scripts/test/mobile-lint.test.mjs`; the lint's JSON read with an assertion, so a crash counts as one.
- [x] T31 [head] Defect list `specs/P001-A.SUITE/defects/suite.json` (`scripts/suite.mjs`, `scripts/suite-events.mjs`, `package.json`), run by `scripts/mutate.mjs` to 0 survivors: `evidence/P001-A.SUITE.mut-suite/mutations.json`, 79 of 79 caught (a screening run first: 79 of 79, and 7 equivalents named in the spec).
- [x] T32 [head] Defect list `specs/P001-A.SUITE/defects/lint.json` (`scripts/mobile-lint.mjs`), run to 0 survivors: `evidence/P001-A.SUITE.mut-lint/mutations.json`, 80 of 80 caught (the screening run: 78 of 79; its survivor, a key not anchored, is killed by a mention used in a call; 4 equivalents named, a fifth killed by a new case).
- [x] T33 [overview] Rewrite `scripts/test/test-names.json`; `node scripts/suite.mjs` exits 0 here and in a fresh clone; refresh `evidence/P001-A.SUITE/suite.txt` and `evidence/P001-A.SUITE/suite-clone.txt` (326 tests, the two known-red items; the clone at d7c626c); spec section "Version 3: defect lists"; card `specs/P001-A.SUITE/CARD.md`.

## Version 3, close (the head's rulings on the builder's open items)

- [x] T34 [head] Retag under CRUCIAL's first list (kind 8, proof scripts): every line that writes or tests `scripts/suite.mjs`, `scripts/suite-events.mjs`, `scripts/mobile-lint.mjs`, `scripts/test/known-red.json` or `scripts/test/p007-issuer.test.mjs` moves from `[head-band]` to `[head]` (T2, T3, T7a, T7b, T8 to T14, T16, T18 to T20, T22 to T24, T28 to T30). T4, T5, T7c and T7d (`legacy/tribe-21-final.json`, `scripts/ui-runner.mjs` and their tests) are on no crucial list and stay `[head-band]`.
- [x] T35 [head] Defect list `specs/P001-A.SUITE/defects/rest.json` for R4 and R5 (`legacy/tribe-21-final.json`, `scripts/ui-runner.mjs`), run by `scripts/mutate.mjs` to 0 survivors: `evidence/P001-A.SUITE.mut-rest/mutations.json`, 5 of 5 caught. R6 and R7 are named in the spec, not listed.
- [x] T36 [head] S3, the last check's major: the test `F3 a known-red test that fails through its before hook is judged by the hook's own message, not node's wrapper` in `scripts/test/suite.test.mjs` (no red log: it passes at 32543b1 and fails with the defect), the defect `message-from-error-not-cause` in `specs/P001-A.SUITE/defects/suite.json`, rerun: 80 of 80 caught; the spec's equivalents and tags corrected; `scripts/test/test-names.json` rewritten; `node scripts/suite.mjs` exits 0 (327 tests, the two known-red items).
