# P001-A.D · Plan

No tables, endpoints or screens: one evidence file, and three texts the orchestrator merges.

| file | change |
|---|---|
| `specs/P001-A.D/spec.md`, `plan.md`, `tasks.md` | new |
| `evidence/P001-A.D/postgres.txt` | new: R1 to R3, raw output |
| `<scratch>/proposals.md` (not committed) | D-NEW-1 for `plan/02-decision-register.md` (R4); OA-05's line for `OWNER-ACTIONS.md` (R5); D's section and report line for `reports/P001-A.md` (R6) |

The evidence is run from the repository root, in order: each command printed as `$ ` and then its output, the scratch folder printed as
`<scratch>`. Downloads go into new empty folders under `<scratch>`; the only thing run from a download is the extracted
`postgres --version` (R3).
