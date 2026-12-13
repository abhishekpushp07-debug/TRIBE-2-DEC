# Brief: aim P001-A.F "NestJS spike: versions, start, memory" (Opus, head work: spec, plan and tasks only; no code, no measurement runs)

## Where F comes from
- The guide, `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md` line 38: "NestJS spike on a side port (:8002). Measure the boot time and `curl` the health endpoint."
- D-195 keeps F (`plan/02-decision-register.md`, D-195 at :703). F's row in `reports/P001-A.md`, line 16, reads: "current NestJS answers /health from PostgreSQL; 10 cold starts, RSS". It depends on E.
- D-195 at :722 makes F, O and S throwaway prototypes (set C p. 23):
  - each commits its tool under `evidence/<id>/`;
  - then the outputs, each naming the tool's commit and path;
  - then the tool is deleted in the closing commit (D-170 at :250).
  - They are doc pockets: check 4 never re-runs a deleted tool, and `scripts/` keeps only production code.
- D-221 (:1176) puts peak build memory for the API on F: "peak memory, where each process is built: F (the API)".
- T is retired (row 29: "numbers come from F (10 cold starts, RSS)"). F's numbers are the baseline T would have given. Read T's note on branch retired-2 if it is merged by then; it asks nothing of F.

## Today's facts
- `apps/api` is a NestJS 11.2.12 app (`apps/api/package.json`).
  - `GET /api/health` (`apps/api/src/health.controller.ts`, 16 lines) answers only after a real PostgreSQL round-trip.
  - It answers with a problem response and `retry-after` when the database is down.
  - `apps/api/src/main.ts` and `db.ts` hold the start-up and the pool.
- D-183 (:484) keeps NestJS as a thin router.
- Node is 24: `package.json` engines are ">=24 <25", at `/opt/node24/bin`.
- PostgreSQL 18 is one shared cluster in the main checkout's root, started by `scripts/pg-bootstrap.sh` (D-223 at :1193). Its app URLs are in `.pgdata-app.env`: never print them.
- C's budget: the memory cgroup limit is 13.35 GiB, with 8.87 GiB of headroom over the working set; 4 CPUs, no quota (D-221; `reports/P001-A.md` C section).
- CLAUDE.md:160: a number that varies is the median of at least 10 runs, with the spread.

Lightness is a law (D15, D16): build the smallest proof that answers F's question.

## Your job
1. Read the four `apps/api/src` files named above, `apps/api/package.json`, and `specs/P001-A.D/` (D's spike: a prototype pocket whose tool and outputs live under `evidence/`). Use D as the precedent for how a prototype pocket is tested and recorded. Then decide F's requirements, at least:
   - "Versions": the installed NestJS, Express adapter and Node versions, against the current published ones. Say where "current" is read and on what date; that the registry is reachable is a fact to check, not assume.
   - "Start": 10 cold starts of the built API on :8002 against the shared PostgreSQL 18. For each, the time from process start to the first `GET /api/health` answering 200 with `db: true`. Report the median and spread.
   - Also the answer while PostgreSQL is stopped: the problem response, with no crash.
   - "Memory": RSS after start and after N health requests (you choose N and say why). Also peak memory of the API's build (the `tsc` build that makes `dist/`), each read by name from a stated source.
   - Define "cold" honestly: a new Node process with a warm disk cache, unless a colder start can be reproduced here. Say which.
   - What F must not do:
     - no change to `apps/api` (a defect found there is recorded and handed to its owning pocket);
     - no new production code in `scripts/`;
     - no CI workflow;
     - no change to D-183, D-201 or D-223.
2. Write `specs/P001-A.F/spec.md`, `plan.md` and `tasks.md`, version 1. Include:
   - the restatement, and requirements R<n> with measurable success lines;
   - the tool's path under `evidence/P001-A.F/`;
   - how its outputs name the tool's commit and path, and the closing commit that deletes it;
   - the review per Rule 70 and D-213: one reviewer with both pairs of lenses, then one fix check on the fix diff;
   - the fold at the merge: a register entry only if a fact forces a decision; F's section in `reports/P001-A.md`, with a report line of at most 160 characters (D-177); the HANDOFF line.
   - The next register id is D-224, unless an earlier fold has taken it; then use the next free one at the fold.
   - Being a doc pocket, F has no `record` step, unless D's precedent says otherwise. Follow D and say which.
3. Task lines follow D-208:
   - exactly one of `[head]`, `[head-band]`, `[hands]`, `[overview]` right after the id;
   - every path in backticks, and no word holding a `/` outside backticks;
   - a `[head]` line names only listed paths or paths under `evidence/` and `specs/`;
   - a `[hands]` or `[head-band]` line names no listed path.

   The list is `git -C <repo> show gp-crucial2:plan/crucial-paths.txt`, and the rules are in `plan/crucial-test.md` on tribe. Check every path against the list.

   Mark which tasks Sonnet could do (`[hands]`) once its trial passes. The measuring runs need judgment about what is honest, so say which are `[head-band]`.
4. A cost estimate (D-213) in the plan, per task group, with a stop at 2×.

Work on a new branch from tribe: `git -C <repo> worktree add <scratch>/wt-F -b f-v1 tribe`. Commit there; do not merge and do not push.

Do not run the API or start PostgreSQL in the aim. A version lookup to state today's published versions is allowed: it is one read.

Before committing, with Node 24 first on PATH (`PATH=/opt/node24/bin:$PATH`), check that:
- `node scripts/gate.mjs check >/dev/null 2>&1; echo $?` prints 0;
- `node scripts/summaries.mjs stale` and `node scripts/summaries.mjs check` print 0;
- `bash scripts/secret-scan.sh specs/P001-A.F` is clean.

## Rules
- Never read mobile/.env or `.pgdata-app.env`'s values.
- Never print tokens, keys, emails, network addresses, database URLs or env values.
- Mask scratch paths as `<scratch>` in committed files.
- No agent or model ids and no UUIDs in committed files.
- Never kill processes by pattern.
- Never write /root/android-sdk, /root/.android or /root/.gradle.

Commit trailers exactly:
Co-Authored-By: (the trailer line the session attribution rule gives)
Claude-Session: https://claude.ai/code/session_01FchHRndQt1dic8YQF8tA3L

## Cost and reply
Cost (D-213): the head's estimate is about $8 of Opus. At about 45 tool calls, stop, commit what you have and report.

Do everything in the foreground and finish before you reply. Final reply, at most 20 lines:
- the commit;
- the requirements, one line each;
- how "cold" is defined;
- the task count per tag;
- the estimate;
- any decision you need from the head.
