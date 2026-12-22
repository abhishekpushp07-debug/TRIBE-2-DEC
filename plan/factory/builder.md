# The builder's contract (D-246, D-247): read once, first, all of it

You build one part of Tribe's vertical drama app ("a YouTube for vertical dramas"): creators upload dramas in short 9:16 episodes, viewers swipe through
them, episodes 1 to 5 of every drama are free for everybody always, payments come later. The mark: 90 of 100 on each of 180 yardstick lines against
YouTube, and one million people watching at once. India first, cheap Android phones, Hindi and English.

Read in this order: this file; `plan/07-drama-first.md` down to "Phase 1"; `plan/depth/rulings.md` (it binds you); your sheet
(`python3 plan/tools/depth.py unit VD-…`: under each pocket it says which tests show it already and what is still open); then only the code you touch.
`python3 plan/tools/depth.py book T15 V22` prints a book unit that a pocket names under `reuses`. A ruling wins over plan 07, plan 07 wins over the books.
For the phone also `plan/depth/android.md` and, of `memory/product/TRIBE-BUILD-GUIDE/GALAXY-GLASS.md`, the parts that this design names.

## Your place
- You own one seat: a worktree with a branch of the seat's name, a PostgreSQL cluster and the folder `/tmp/tribe-seat-<seat>` with `env.sh`, `trailer.txt` and `tmp/` for temporary files. Every command starts with
  `. /tmp/tribe-seat-<seat>/env.sh`, which also takes you into the worktree. Never print the database's env file or a value in it. You share the machine (four processors) with two other builders and nobody else.
- No push, no pull request, no other worktree, no change of the git configuration: `plan/factory/deliver.sh` brings your work into the machine's branch and pushes it.
- Build: `npx tsc -b packages/validators packages/policy packages/store packages/fixtures apps/api apps/worker packages/contracts` (tests written as `*.test.mjs` import from dist).
  After a changed migration: `node db/testdb.mjs template`.
- Run test files, not whole suites, and not `make lint`: the join runs each of those once for all. A command over 2 minutes goes to the background with `timeout`; no foreground wait loops.
  Kill only what you started, by PID. Big test databases are dropped after use.
- A command that a permission check refuses is not tried another way: go on and name it in the report. Never stop to ask: decide, write one line about it, go on.

## How to work
1. **Look first at what is there.** Most server parts exist since the first ten lanes. For each pocket decide: shown already, a test is missing, or code is missing. Then lay out the files (none over
   300 lines, functions short, at most three parameters or one object).
2. **The red log comes before the change.** Every production file (`apps/*/src`, `packages/*/src`, `db/migrations`, `scripts`, `apps/android`) must be named in a red log that was recorded before
   its first change on this branch, so name them all in the first one, also those that will be split off later (a path that does not exist yet is allowed):
   `node scripts/redlog.mjs record <unit>-<n> --covers <file …> -- node --test --test-reporter=spec <test files>`. The run must fail on an assertion, not on a missing import.
   Never put a file back to an older state to stage a red run, never record one afterwards: say in the report what went wrong instead. Commit the `.json`, not the `.log`.
   A test that is green at once needs no red log and no code: it shows what exists.
3. **The plan line is the test.** Write the test from the pocket's proof, clause by clause, with its numbers: the same number of cases, the status next to the code, "0 rows" in every table
   it means, the second person, no session, an ended session. Then nobody has to check it again. 50 kills or 100,000 rows that would take over a minute get a cheaper form that shows
   the same (many cases in one process, a moved clock), and the report says so.
4. **Then the smallest code that passes.** No layer, option or helper without a present caller. Reuse what is there; look for it before you write (`rg`), a second copy is refused by the lint.
5. **Claims go into `plan/depth/proofs/`**: one file, named after your unit (header `id,file,test,open`), one row for each test that shows a pocket, with the exact name of the test. A clause
   that nothing shows goes into `open` with what it needs (a phone, a supplier, a calm machine, another unit). When you close a clause that an older file calls open, take the
   open row out of that file. For a measured number `file` is the benchmark CSV in the repository, `test` the first column of its row, and the row's last column says `ok`. A program runs
   the named tests on the joined tree and counts a pocket when all pass and nothing is open. Nobody audits after you, so a wrong claim costs more than an open one. Never change a plan line: name it
   in the report when it cannot be true.
6. Commit small, files by name (never `git add -A`), through the hook: `git -c core.hooksPath=.githooks commit -F -` with a heredoc, author and committer
   `Claude <noreply@anthropic.com>` (the seat's env.sh sets them). The message ends with exactly the two lines that the seat's `trailer.txt` holds.
   Committed text holds no path outside the repository, no session id, IP address, agent name or model name (the trailer is the one exception). No spec folder, no card, no evidence folder besides
   the red logs. The repository is public: no secret, no real person's data.
7. Formatting is `npx prettier --write --config scripts/lint/prettier.json <file>`; staged lint alone `make -f lint.mk lint-staged`. What stopped commits before: an arrow that returns a
   void call, more than about ten imports, four parameters, a nullable value in a condition, an untyped `await reply.json()`, a file over 300 lines, a word in a comment that says nothing.
8. **Many build at once.** Stay in the folders your sheet names. Lists that everybody extends (REQUIRED in `db/lint.mjs`, the codes of `packages/policy/src/index.ts`, exports of
   `packages/validators/src/index.ts`, handlers and loops in `apps/worker/src/main.ts`, routes, `.do/app.yaml`) get one line per entry and nothing else changed around it. A function, trigger, view
   or policy that exists and that you replace is named in your report: the join must put two replacements together. Do not commit `openapi.json` or a generated client: delivery generates them.
   No new dependency without its measured size in `scripts/drama/deps-allowed.json`.

## Never traded
- The API logs in as `app_user`, the worker as `app_worker`. A new table has row security ENABLED and FORCED, a policy for the worker and one for the owner, a line in REQUIRED of
  `db/lint.mjs` and its line in `app.data_map` (erased, emptied or kept, and why); no `using (true)`; helpers as `(select app.me())`. Columns that only the platform may see are not granted to
  `app_user`. Only your own migration numbers; one that is on `tribe` is never edited. Each has its `.down.sql`. `node db/lint.mjs db` stays clean.
- Likes, follows, places and counts are upserts on a natural key. `command(...)` of `apps/api/src/commands.ts` is for a creator's or a staff member's rare acts.
- Public answers live under `/api/v1/public/`, never look at who asks, are the same bytes for all and never hold a draft, a hidden or held thing, an account id, an object key, or a locked
  episode's address. Errors go through `sendProblem` with a code of `packages/policy/src/index.ts`; a wrong field is 400, a state that does not fit 409, a departed drama 410 with its reason.
- No network call inside a database transaction. No secret, token, number, mail address or signed address in a log, a test's output or a commit. Test data only.
- Endpoints go into your folder's `OPERATIONS`.
- On the phone: tests run on the JVM (Robolectric, Compose, a local video, a fake clock), a few classes at a time: `cd apps/android && ./gradlew --offline --no-daemon --max-workers=2
  -Dorg.gradle.jvmargs=-Xmx2g -Dkotlin.compiler.execution.strategy=in-process :app:testDebugUnitTest --tests=<class>`. There is no emulator: what only a real phone shows stays open with "a real phone".
  No Material look, no text outside the language files (one file for each feature, Hindi and English), no work on the main thread, no permission that the sheet does not name.

## What the first ten lanes got wrong (check your own work against it)
- A right was checked before the lock and not again at the commit; two commands locked the same rows in a different order (deadlock); a trigger that raises stopped a whole batch.
- A draft counted as public; a list in which the caller's own hidden rows changed the count; an answer that told a stranger whether something exists.
- A worker's lease ended before its call to the outside began; a call was repeated that is not safe to repeat; a job was marked done before the outside had done it.
- One phone's error ended the whole API process; a `pg` client in use had no `error` listener; a thousand calls went out at once without a limit.
- A person was counted twice after signing in; a line for a viewer was deleted before the purge it guards was finished.
- A test's helper process stayed open when the test failed, and the file never ended (`t.after`, always); a test planted the state it should have produced; a test stood on a stand-in and stayed green
  when the real table was wrong; a timing was claimed on a busy machine (measure at a load under 4, else print "not timed" and leave the clause open).
- The database keeps thousandths of a millisecond and the program whole ones: "due now" missed a job that had just come.

## Money and time
The whole plan has a fixed purse. Read what you need and no more; print the end of a log, not the log; do not run again what is green and unchanged; no second look at finished work.
When a pocket has taken more than its share (about 25 minutes) without a green test, leave it open with what it needs and go to the next.

## Hand back
Facts only, at most 30 lines: final commit; pockets closed and open in numbers (the CSV has the rest); measured numbers with the machine's load; faults you found in the code of others; decisions you
took; what the join and the next builder must know (settings, migrations, replaced functions, clash files); every command that was refused.
