# Ledger row · T002-P2

Fields from `plan/04-pocket-method.md` §5. "Pending" means not yet known.

| Field | Value |
|---|---|
| ID | T002-P2 |
| Tribe phase | Tribe 2 |
| Source phase | A (PB p.18 actor matrix, PB p.23-24 fixture naming) |
| Release wave | none (Stage 0 foundation, before the first wave) |
| Title | Deterministic synthetic fixture generator |
| Owner | builder E1 (main agent); approver: owner via root |
| Actor | harness and later pockets needing synthetic data |
| Precondition | P1 harness exists |
| Baseline commit | 79e1e4df3cc0fa6622574095e5088aeb69b624f5 (Tribe 1 evidence; app baseline e1070db) |
| Candidate commit | 1ab2062fb6c2d5614b577e7f35d6422f9edacf40 |
| Flags/config | none (server-side flags arrive in Tribe 5) |
| Scope files | backend/modules/platform_evidence/__init__.py, fixtures.py; backend/tests/harness/checks.py, test_fixtures.py; docs/evidence/tribe/phase-002/fixtures/ |
| Fixture hash/version | fx-1; seed 42 sha256 f1cde815aaef7c23d10160307318f00a105270f94ae56256328bded5d01e6eb2; seed 7 sha256 6f5646200c5fb4e2b15c6b49d764dcbedd4472f4f40d811083730f463b13668b |
| Test command + exit code | python -m modules.platform_evidence.fixtures --seed 42 -> 0 (twice, same hash); --seed 7 -> 0; harness both profiles -> 0 (fixtures.* checks, synthetic.fixture_load_roundtrip); pytest -> 0 |
| Proof links | docs/evidence/tribe/phase-002/fixtures/seed-42.json, seed-7.json; docs/evidence/tribe/runs/run_20261203t073306z_6801a0.json, run_20261203t073308z_2d74e7.json |
| Accepted risk | fixture bytes depend on Python's random.Random (stable within CPython 3.x); a version bump changes FIXTURE_VERSION |
| Rollback | git revert 1ab2062 |
| Label | Verification pending (builder checks passed; independent tester not yet run) |

Written (UTC): 2026-12-03T07:35:39Z
