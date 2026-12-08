# P005 close report: test and evidence spine (2026-12-08)

**A. Scope.** P005 adds:
- the tests-first gate, built first and then applied to P005's own later pockets;
- the shared fixtures and helpers: barrier, fault injection, expiry, late-response guard;
- the Android UI runner;
- the evidence tools: evidence pack, contract diff, rehearsal report, founder-check generator, tester briefing;
- report hygiene: red-log checker, suite check, number labels, redaction and secrets scanners;
- the 3-strikes tracker;
- the expired-key sweep (D-146).

P006 has not started. Labels: [measured] means run here; [inferred] means derived from measured numbers; [guessed] means an estimate. All throughput and time figures were measured under the **4-CPU quota (cgroup cpu.max 400000/100000)**.

**Tests first.**
- The gate was built first, its own red log recorded by hand (`redlogs/P005-B-manual.log`, written before `gate.mjs` and `redlog.mjs` existed).
- Every later pocket used `scripts/redlog.mjs record` before touching its production files. The ledger holds 38 red logs [measured].
- The gate caught one breach of my own: I edited `packages/fixtures/src/index.ts` with no red log (`evidence/gate-caught-own-breach.json`). I reverted the edit, recorded `P005-CD-index` and redid it.
- The red-log checker also rejected five of my own red logs, because the child process's stack trace leaked into the assertion message. I fixed the tests (output now goes on one line) and recorded them again.
- The tester's fixes after iterations 33 and 34 each got a red log first (`P005-T2`, `U2`, `L2`, `R2`, `B4`, `SWEEP3`, `X2`, `SWEEP4`).
- A fresh-clone `make verify` found that `secret-scan.sh` always scanned `/app`, not the clone it ran in (`clone-verify-red-secret-scan-path.log`). Fixed test-first (`P005-U3`). The fresh clone then passed in 84 seconds [measured] (`clone-verify-green.log`).

| Pocket | Status | Evidence |
|---|---|---|
| A restate | ✅ this report | — |
| B one command per layer | ✅ `npm run test:{harness,api-unit,mobile-unit,worker,api-integration}`; `make verify` runs the gate first, then every layer, then the suite, numbers, scans and contract steps | `make-verify-final.log` |
| B tests-first gate | ✅ `scripts/gate.mjs` (in verify) and `scripts/redlog.mjs`; config `/app/gate.config.json` | `redlogs/`, `scripts/test/gate.test.mjs` (7 tests) |
| C fixtures | ✅ creator, buyer, second buyer on the same device, expired session, staff reviewer, all synthetic | `packages/fixtures/src/standard.ts`, `green-fixtures-latest.log` |
| D barrier | ✅ `barrier(n)` and `assertOverlap`, which fails when the runs never overlapped | `spine.test.ts`, `q1401-planted.json` |
| E fault injection | ✅ response dropped after the server acted, slow network, provider timeout, worker killed mid-job: one effect each | `green-faults.log` |
| F expiry helper | ✅ session revoked for real (epoch); grant, consent and staff access by clock or revoke (V-44) | `green-expiry.log` |
| G second-account harness | ✅ reducer and persisted cache both refuse the late response | `green-latest-q1403.log` |
| H Android UI runner | ✅ Expo web plus Chromium with an Android profile, chosen with evidence (V-37) | `ui-proof.json`, `ui/P005/screens/proof-home-empty.png` |
| I named screenshots | ✅ `<feature>/screens/<state>.png`, saved even when the check fails | `scripts/test/ui.test.mjs` |
| J test-double policy | ✅ marked doubles only for paid providers: payments-webhook and remote-delivery; the clock is a port | `node scripts/doubles.mjs` |
| K number labels | ✅ `scripts/numbers-lint.mjs` runs on this report in verify | tools tests |
| L evidence pack | ✅ six files; refuses a red log with no assertion or a log that is not green in every run | `memory/product/try/evidence/P005/` |
| M red-log checker | ✅ rejects passing runs and import, syntax or setup errors | gate tests |
| N suite reporter | ✅ names each failing test; warnings, skips and todos count as failures | tools tests |
| O stop rule | ✅ the third strike writes a visit item and marks the pocket blocked | tools tests |
| P contract diff | ✅ `scripts/contract-diff.mjs` (files or `ref:`) | evidence tests |
| Q rehearsal report | ✅ up, down and up, with every table's row count | `rehearsal-report.md` |
| R founder check | ✅ six steps, two phones, pass boxes; columns rebuilt from flattened text (V-42) | `founder-check-A01.md` |
| S tester briefing | ✅ template plus check (at most 8 criteria, seed facts, deviations) | `tools/TESTER-BRIEFING.md`, `briefing-1.md`, `briefing-2.md` |
| T redaction scanner | ✅ emails, phones, Bearer and raw tokens, key=value secrets, signed links, card numbers; reads reports too | tools tests |
| U secrets scanner | ✅ also catches raw provider tokens; planted self-test; no longer truncates the verify log | tools tests |
| V no quarantine | ✅ skips, todos and focused tests fail verify | tools tests |
| W converge | ✅ P002–P004 rerun: restart checks, database-stop recovery, isolation and command suites | `p002-restart-rerun.log`, `p002-pgstop-rerun.log` |
| X harness evidence | ✅ all 8 planted faults caught (the 7 of Q-1401 plus a secret in the repo failing `make scans`) | `q1401-planted.json` |
| Y tester | iteration 33: 10 of 12 passed. All fixes were made test-first. Iteration 34: 26 of 26 retest checks passed and found one new issue (secret-scan hits did not fail `make scans`), now fixed test-first (`P005-X2`, `SWEEP4`) | `/app/test_reports/` |
| Z close | commit plus STATUS | `git log -1` |

**Expired-key sweep (D-146).**
- Migration `0004_key_sweep` lets `app_worker` see and delete only keys whose `expires_at` has passed by the database clock.
- The sweep runs in small batches with one audit row per batch: on the worker's schedule (hourly) and from `ops.js sweep-keys`.
- The worker cannot delete a live key (tested).
- It was applied to preview as a visible cutover: `{"ran":["0004_key_sweep"]}`.

## Quality requirements (measured)
| Q | Must | Result |
|---|---|---|
| Q-1401 planted faults not caught | 0 | **0 of 7**, plus the extra wiring check: 0 of 8 [measured] (`q1401-planted.json`) |
| Q-1402 minutes for `make verify` on the 4-CPU quota, median of 3 | ≤ 15 | **1.34** [measured]: runs of 81.0, 80.6 and 80.5 seconds [measured] |
| Q-1403 late responses accepted after an account switch | 0 | **0 of 200** in the screen guard and **0 of 200** in the second-account reducer and cache [measured]; 109 of 200 responses released before the switch were accepted correctly [measured] |

## Decisions and visit items
- Applied: D-145 (P004 accepted with a tests-first deviation; P005 builds the gate first) and D-146 (rulings on V-32 to V-36, including the CPU-quota correction).
- New visit items: V-37 to V-44 in `VISIT-LIST.md`:
  - V-37: the runner choice;
  - V-38: gate granularity;
  - V-39: gate base per phase;
  - V-40: the remote-call timeout found by E;
  - V-41: redaction scanner scope;
  - V-42: founder-check columns;
  - V-43: sweep schedule;
  - V-44: expiry helpers for kinds not yet built.
