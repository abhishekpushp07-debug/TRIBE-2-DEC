# Ledger row · T002-P4

Fields from `plan/04-pocket-method.md` §5. "Pending" means not yet known.

| Field | Value |
|---|---|
| ID | T002-P4 |
| Tribe phase | Tribe 2 |
| Source phase | A (decision ledger, PB p.4, 7) |
| Release wave | none (Stage 0 foundation, before the first wave) |
| Title | Decision ledger: README (format, supersede-never-delete), 0001 harness design, 0002 OpenAPI path |
| Owner | builder E1 (main agent); approver: owner via root |
| Actor | owner, builders and testers reading decisions |
| Precondition | P0-P3 committed |
| Baseline commit | 79e1e4df3cc0fa6622574095e5088aeb69b624f5 (Tribe 1 evidence; app baseline e1070db) |
| Candidate commit | the commit that adds this file (git log -1 --format=%H -- docs/evidence/tribe/pockets/T002-P4/ledger.md) |
| Flags/config | none |
| Scope files | docs/decisions/README.md, 0001-evidence-harness-design.md, 0002-openapi-at-api-path.md; docs/evidence/tribe/pockets/T002-P4/ |
| Fixture hash/version | not applicable |
| Test command + exit code | python -m modules.platform_evidence.hygiene -> 0 (docs/decisions scanned); harness read-only -> 0 |
| Proof links | docs/decisions/ |
| Accepted risk | none |
| Rollback | git revert of this pocket's commit (documentation only) |
| Label | Verification pending (builder checks passed; independent tester not yet run) |

Written (UTC): 2026-12-03T07:36:42Z
