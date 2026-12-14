# Builder checklist (D-233): read before the first edit, check before handing back

Every line is a finding some review made. A new finding type adds a line here.

## Before the first edit
1. Read only the context pack the brief names (unit spec part, contracts, file list, this checklist).
2. Merge tribe into the branch (never rebase). Link `node_modules` and `.venv-lint` from the main checkout.
3. Never touch the shared git config (`core.hooksPath` included), never stop the shared PostgreSQL cluster, never read env files.

## While building
4. Tests first: each test recorded red with `node scripts/redlog.mjs`, failing on its own assertion, before its code.
5. Every rule has a pass-side case and a fail-side case; each side gets a planted defect in the stage's list (R-g).
6. Normal-work forms first: the code a builder writes every day must pass or fail correctly before any evasion form.
7. Error and fix texts are asserted whole, not by a fragment.
8. Scale rules (D-194): no await in a loop, no `*Sync` call, no module-level mutable state; state lives in the database.
9. Money, auth and row security: deny by default; a test for the second account and for the forged actor.
10. A known failure at the base is recorded by name and status and must look the same after.

## Before handing back
11. New tests: `node scripts/suite.mjs --write-names`; a file named in a `CARD.md` changed: one line in that card.
12. New crucial files: their paths on `plan/crucial-paths.txt`; a `[head]` task line names only listed paths, in backticks.
13. A file a mutation list binds changed: re-run that list (`node scripts/mutate.mjs <list>`); never edit evidence by hand.
14. `make lint` exits 0; `node scripts/gate.mjs check`, `node scripts/summaries.mjs stale` and `check` each exit 0.
15. `bash scripts/secret-scan.sh` (no argument) says 0 hits; no scratch paths, UUIDs, IPs, agent or model ids in committed text.
16. Stage files by name, never `git add -A`. Push nothing. Kill only your own processes, by PID.
17. Report in 20 lines or fewer: commits, checks with their numbers, cost, open points.
