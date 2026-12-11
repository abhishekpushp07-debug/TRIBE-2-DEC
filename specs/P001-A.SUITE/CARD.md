# P001-A.SUITE · A harness suite a machine can judge (Rule 62: add no new failure)
**Does:** `make test` runs the harness layer through `scripts/suite.mjs`. It builds what the harness reads, runs `node --test` on `scripts/test/*.test.mjs` and judges node's own events against the known-red list and the expected test names. `scripts/mobile-lint.mjs` follows session keys across files and re-exports, with the TypeScript parser or line by line. Five other harness items are fixed: the legacy commit, the browser fallback, `make scans` alone, the issuer test's .env read, and the build the harness needs.
**Files and interface:**
- `scripts/suite.mjs [--dir d] [--list f] [--names f] [--no-build] [--write-names]` prints the spec output and one JSON line. Exit 0: clean. Exit 1: a new failure, a listed test that did not fail as expected, a skip or todo, no tests, an exit code no known failure explains, a repeated path, or a name not listed or not run. Exit 2: the list, the names or the build. It sets its exit code, so a pipe gets all its output (V1).
- `scripts/suite-events.mjs`: the node test reporter that writes one JSON line per test or suite.
- `scripts/test/known-red.json` (two P007-A02 items, each with its expected message) and `scripts/test/test-names.json` (written by `--write-names`).
- `scripts/mobile-lint.mjs <app>`: the session rule (R3, F4, G1, SN1 to SN5, V2 to V4); the output names the reader.
- `legacy/tribe-21-final.json` (R4), `scripts/ui-runner.mjs` (R5), `Makefile` (R6), `scripts/test/p007-issuer.test.mjs` (R7), and `package.json` (`test:harness`, F6).
**Tests:** `scripts/test/suite.test.mjs` and `scripts/test/mobile-lint.test.mjs`, with the R4 to R7 cases in their own files; red logs `evidence/redlogs/P001-A.SUITE.r1.json` to `evidence/redlogs/P001-A.SUITE.r28.json`.
**Mutation evidence:**
- `evidence/P001-A.SUITE.mut-suite/mutations.json`: 80 defects of `specs/P001-A.SUITE/defects/suite.json` on the reporter, its event reporter and `package.json`, all caught.
- `evidence/P001-A.SUITE.mut-lint/mutations.json`: 80 defects of `specs/P001-A.SUITE/defects/lint.json` on the lint, all caught.
- `evidence/P001-A.SUITE.mut-rest/mutations.json`: 5 defects of `specs/P001-A.SUITE/defects/rest.json` on the legacy record and the browser fallback (R4, R5), all caught; R6 and R7 rest on their red logs (reasons in the spec).
- Equivalents left out, with reasons in `specs/P001-A.SUITE/spec.md`: 5 in the reporter and 1 in the lint; the last check (S3) disproved four earlier claims: one is now killed, three wait for the follow-up pocket.
**Runs:** `evidence/P001-A.SUITE/suite-before.txt` (7 failing items at the base), `evidence/P001-A.SUITE/suite.txt` and `evidence/P001-A.SUITE/suite-clone.txt` (exit 0, exactly the two known-red items; both at d7c626c, 326 tests; after T36 the reporter gives exit 0 with 327 tests; on tribe after the merge of 10 Dec with P001-A.PROG 4j, 330 tests, `scripts/test/test-names.json` rewritten; on the branch of P001-A.A version 4e before its merge into tribe on 12 Dec, 345 tests, 343 pass and the two known-red; P001-A.I's merge renamed 7 of its test names and added 2, and P001-A.A's renamed 6, each written with `--write-names`).
**Decisions:** D-208 and D-210, D-211. Tags (T34): the reporter, its event reporter, the lint, the known-red list, the issuer test, `Makefile`, `package.json` and the defect lists are `[head]` (CRUCIAL's first list, kind 8); the legacy record and the browser runner are `[head-band]`.
**Rulings:** F1 to F6 (review of 10 Dec), G1 to G4 and SN1 to SN6 (fix checks), V1 to V4 (version 3), in `specs/P001-A.SUITE/spec.md`.
**Open:**
- The two known-red items belong to P007-A02. `scripts/rollback-legacy.sh` is noted for P001-A.S4.
- SUITE follow-up pocket (S3's minors, review of 10 Dec): killing cases for `kind` without a type (a failing file-level `after` hook), .tsx or .jsx parsed as plain TS, and the join after `==`; the line reader's mention inside a quoted string; a thrown BigInt's message; a hook that throws a plain string (its cause read as text, fix check of 84172c5); and four plants that lived (the runner's stderr, a set call on secureCopy, a blank line inside a multi-line import, a second declarator's export).
- Known limits: SN6, and an exit 2 after the run can still cut the printed output short through a pipe.
**Cost:** see the cost ledger, plan/cost-ledger.csv.
