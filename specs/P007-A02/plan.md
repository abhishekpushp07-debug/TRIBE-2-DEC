# P007-A02 · Build plan

## Before building
Use lean-context and `plan/builder-checklist.md`. Keep a separate P007-A02 worktree. Wait for P002 and P003 S1 before building sign-in (D-233).
D-200 choice 6 requires new executable tools to be TypeScript. Run `node scripts/unit-new.ts P010-A06` from the root with Node 24 for a new draft. The .mjs suffix in the factory plan would fail lint. Each draft has a brief, plan, spec and ordered worklist. Assign exact file paths before promoting a row to a task. Existing folders remain unchanged.
Run `node --test --test-reporter=spec scripts/test/unit-new.test.mjs` for the generator. To collect just these names, point a fresh `.lint/unit-only/` at the one test with a file symlink, add an empty JSON array as `known-red.json` in that folder and run the command in `evidence/P007-A02/generator.txt`. Merge the resulting names by file.

## S1 · Contracts and data
Resolve `docs/design/sign-in.md` §5 against the contract under `packages/contracts/`. Plan a reversible migration and forced row policies under `db/migrations/`. Register exact paths before any code.
## S2 · Rules and effects
Use `docs/design/sign-in.md` §§2–7 and §10. API owns commands, session expiry and the SMS outbox. The test sender has no network. Apply the full defect list to authentication and row policies.
## S3 · Android and failure states
Use the P006 shell, encrypted storage and switch cleanup. Number, code, PIN, recovery and settings run in Hindi and English on the dark theme.
## Converge and close
Reconcile planned test names with results, review both L1 lenses and record gaps, measured costs and device evidence. No release or ledger credit at scaffold time.
