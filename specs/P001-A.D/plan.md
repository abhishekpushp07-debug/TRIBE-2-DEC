# P001-A.D · Plan

No tables, endpoints or screens: three evidence files, and four texts the orchestrator merges.

| file | change |
|---|---|
| `specs/P001-A.D/spec.md`, `plan.md`, `tasks.md` | new |
| `evidence/P001-A.D/postgres.txt` | new: R1 to R3, raw output |
| `evidence/P001-A.D/suite.txt` | new: the harness at the start commit and at the evidence commit (R6) |
| `evidence/P001-A.D/review.md` | new: the independent review's typed findings and their answers (D-172) |
| `<scratch>/proposals.md` (not committed) | D-NEW-1 for `plan/02-decision-register.md` (R4); OA-05's line for `OWNER-ACTIONS.md` and a row for `plan/conflicts.md` (R5); D's section and report line for `reports/P001-A.md` (R6) |

Downloads go into new empty folders under `<scratch>`; the only thing run from a download is the extracted `postgres --version` (R3).
Skills (rule 17, D-198): spec-kit (spec, plan and tasks first), lean-context (bulk reads and checks in scripts), supabase-postgres-best-practices (the PostgreSQL choice).
