# Ledger row · T002-P1

Fields from `plan/04-pocket-method.md` §5. "Pending" means not yet known.

| Field | Value |
|---|---|
| ID | T002-P1 |
| Tribe phase | Tribe 2 |
| Source phase | A (verification harness A/C/Z, PB p.21-22) |
| Release wave | none (Stage 0 foundation, before the first wave) |
| Title | Evidence harness runner: one command, read-only and synthetic-write profiles, five statuses, control self-test |
| Owner | builder E1 (main agent); approver: owner via root |
| Actor | owner or tester running the harness |
| Precondition | no backend tests existed (pytest exit 5 at baseline) |
| Baseline commit | 79e1e4df3cc0fa6622574095e5088aeb69b624f5 (Tribe 1 evidence; app baseline e1070db) |
| Candidate commit | cc773a997533330987dc0425c9c353216755153b; repair c8650b28e0aa575f06098694e75f5ff5c01b6250 (clearer read-only write message) |
| Flags/config | none (server-side flags arrive in Tribe 5) |
| Scope files | backend/tests/harness/run.py, core.py, checks.py, conftest.py, test_runner.py; docs/evidence/tribe/runs/ |
| Fixture hash/version | not applicable in P1 (fixtures added in P2) |
| Test command + exit code | python tests/harness/run.py --profile read-only -> 0; --profile synthetic-write -> 0; --profile read-only --self-test-break-control -> 2 (expected); pytest -> 0 |
| Proof links | docs/evidence/tribe/runs/run_20261203t073155z_26c60a.json, run_20261203t073157z_b2aa0d.json, run_20261203t073158z_35e6da.json |
| Accepted risk | read-only proof uses MongoDB top write counters (insert/update/remove); index builds are not counted |
| Rollback | git revert cc773a9 (new folder only; nothing imports it) |
| Label | Verification pending (builder checks passed; independent tester not yet run) |

Written (UTC): 2026-12-03T07:35:39Z
