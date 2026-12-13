# P001-A.COST · Cost per unit at API list prices

Phase P001-A (Build), pocket COST, a tool script. It was built on 9 Dec 2026 under D-202 (plan/02-decision-register.md:916-922):
`scripts/cost-report.py`, its test `scripts/test/cost-report.test.mjs`, its red log `evidence/redlogs/P001-A.COST.log` and the
ledger `plan/cost-ledger.csv`. This spec is written on 13 Dec, after the build, so that the progress tool can find the test it
names (check 3); it adds no requirement. Plan 05 called the pocket a retire candidate (`plan/05-builders-all.csv`, row
P001-A.COST: "`scripts/cost-report.py` (D-202) and `scripts/budget.py` (GP) meet it"). The head's ruling (13 Dec): a
retired pocket is one whose work is dropped or done elsewhere; this work was done under this pocket's own id, with its own red
log and test, so it is recorded and marked done rather than retired.

## Requirements (each from where it was set)

- **R1.** The report prices a session's model calls at API list prices, each call once, from the transcript folder and its
  subagents (`scripts/cost-report.py:1-6`; D-202). Test: "prices every call once, 1-hour cache writes at twice the input price".
- **R2.** `--since` drops earlier days (the usage line, `scripts/cost-report.py:3`, names the flag). Test: "--since drops earlier days".
- **R3.** After every workflow, the report's numbers go to `plan/cost-ledger.csv`: date, unit, model, job, dollars
  (plan/03-cost-plan.md:63, K7).
- Later requirements of the same file (prices per current model, `--since` with a time, units and jobs, `budget.py log`) belong
  to the God's Plan tools unit: `specs/P001-A.GP-tools/spec.md:13-18` and its R23 to R26, tested in
  `scripts/test/budget.test.mjs`; that unit closes them, not this pocket.

## Tests

Test file: `scripts/test/cost-report.test.mjs`, red before the build (`evidence/redlogs/P001-A.COST.log`: 2 of 2 failed, the
script missing) and green at HEAD (`evidence/P001-A.COST/tests/`, recorded 13 Dec by `scripts/progress.py record`):

- `prices every call once, 1-hour cache writes at twice the input price` (R1)
- `--since drops earlier days` (R2)

## Known gap

The ledger holds two rows (8 and 9 Dec); K7 asks for a row after every workflow. Each unit's close writes its rows from now on
(D-226); the rows from 10 Dec to now are written with `scripts/budget.py log` in one pass by the head before P001-A.Y.
