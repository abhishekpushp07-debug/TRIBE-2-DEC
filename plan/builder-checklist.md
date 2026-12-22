# Builder checklist (D-233, D-239): read before the first edit, check before handing back

## Before the first edit
1. Read your brief and the files it names. Merge the base branch into yours; never rebase.
2. Give the worktree its own `node_modules`: `cp -al <main checkout>/node_modules .`, or `npm ci`. Never a link: through a link `@tribe/*` is the main checkout's code. `.venv-lint` may be a link.
3. Set `TESTDB_TEMPLATE=tribe_template_<lane>`; `node db/testdb.mjs sweep` then drops only that lane's databases.
4. Never write the shared git config, stop the shared PostgreSQL cluster, or read or print an env file.
5. The hook, for one command and with no config written: `git -c core.hooksPath=.githooks commit …`. It scans the staged files for secrets and lints the staged TypeScript and JavaScript. `git config --worktree` needs a shared setting, so it is not used.

## While building
6. Tests first: one red log per stage, failing on an assertion, before its production files exist or change: `node scripts/redlog.mjs record <id> --covers <file …> -- <test command>`. Commit the `.json` only.
7. A production file that already changed without a red log is reported, never covered afterwards.
8. Every table and endpoint: a second-account test, a no-session test and, where it applies, a revoked-session test. Deny by default.
9. No await in a loop, no `*Sync` call in a service, no state kept in a module; state lives in the database.
10. No skipped, todo or focused test, and no list of test names: a new test file in a known folder runs by itself.
11. Not needed for a feature: a spec folder, a card, an evidence folder, a mutation list, a crucial-path line.

## Before handing back
12. Your own tests, then once `npm test`: every layer, at the same time. Android has its own `make verify-android`.
13. `make lint` and `node scripts/gate.mjs check` exit 0. The gate asks for red logs and runs the full secret scan; what it lists under `stale_evidence` fails nothing.
14. Stage files by name. No scratch path, session id, address, agent or model name in committed text. Push nothing.
15. Report every check with its number, and what you did not do. Stop only processes you started, by PID.

## Before a release
16. `node scripts/gate.mjs check --release`: the lists under `mutation` in `gate.config.json` (row security, sessions, receipts; at most 8) must be fresh. Re-run a stale one with `node scripts/mutate.mjs <list>`; never edit evidence by hand.
