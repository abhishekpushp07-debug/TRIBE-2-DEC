# Ledger row · T002-P3

Fields from `plan/04-pocket-method.md` §5. "Pending" means not yet known.

| Field | Value |
|---|---|
| ID | T002-P3 |
| Tribe phase | Tribe 2 |
| Source phase | A (PB p.23-24 evidence hygiene) + plan/04-pocket-method.md §5 |
| Release wave | none (Stage 0 foundation, before the first wave) |
| Title | Evidence hygiene scan with planted-value self-test, and ledger row writer |
| Owner | builder E1 (main agent); approver: owner via root |
| Actor | harness (every run) and builder (ledger rows) |
| Precondition | Tribe 1 scan (phase-001 commands.md §6) |
| Baseline commit | 79e1e4df3cc0fa6622574095e5088aeb69b624f5 (Tribe 1 evidence; app baseline e1070db) |
| Candidate commit | the commit that adds this file (git log -1 --format=%H -- docs/evidence/tribe/pockets/T002-P3/ledger.md); repair 5ad1baf9d7ed75163c4635fb1a0b0be88a01d8ab (US phones, spaced 12-digit IDs, bearer tokens; 15 plants) |
| Flags/config | none (server-side flags arrive in Tribe 5) |
| Scope files | backend/modules/platform_evidence/hygiene.py, ledger.py; backend/tests/harness/checks.py, test_hygiene.py, test_ledger.py; docs/evidence/tribe/pockets/ |
| Fixture hash/version | fx-1 seed 42 (fixture output also hygiene-scanned) |
| Test command + exit code | python -m modules.platform_evidence.hygiene --self-test -> 0 (12/12); python -m modules.platform_evidence.hygiene -> 0; harness with a scratch fake token -> 3 (expected, file and line named); pytest -> 0 |
| Proof links | docs/evidence/tribe/phase-002/summary.md; docs/evidence/tribe/runs/ (run with exit 3 is the JRN-8 proof) |
| Accepted risk | pattern scan can miss novel secret formats; literal .env value matching covers this repository's own secrets |
| Rollback | git revert of this pocket's commit |
| Label | Verification pending (builder checks passed; independent tester not yet run) |

Written (UTC): 2026-12-03T07:35:39Z
