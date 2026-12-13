# P001-A.F · NestJS spike: versions, start, memory

Phase P001-A (Build), pocket F, a doc pocket (D-167) and a throwaway prototype (D-195, register :722; set C,
TRY_02_Engineering_V3, p. 23): its one tool is committed under `evidence/P001-A.F/`, then its output, then the tool is deleted in
the closing commit (D-170, register :254). No production code, no tests. Guide source:
`memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:38`. Changes a screen: no. Version 1, 12 Dec 2026, amended the same day by the head's rulings F1 to F4 and G1 to G3.

## Restatement

The guide asks for a NestJS spike on a side port (:8002), its boot time, and a `curl` of the health endpoint (P001.md:38). D-195
keeps F and states its proof as "current NestJS answers /health from PostgreSQL; 10 cold starts, RSS" (`reports/P001-A.md:16`,
depends on E). T is retired and its numbers come from F (row T, :29), so F's numbers are the baseline T would have given. D-221
(register :1176) gives F the API's peak build memory.

There is no spike to write: `apps/api` already is the NestJS app (D-183, register :484, keeps NestJS as a thin router).
`GET /api/health` answers `{ ok: true, db: true }` only after a real `select 1` on PostgreSQL, and a problem response
`DB_UNAVAILABLE` with `retry-after: 5` when the query fails (`apps/api/src/health.controller.ts:8-14`). :8002 is already the API's
default port (`packages/policy/src/config.ts:7`). So F measures the built API as it is, against E's shared PostgreSQL 18
(D-223, register :1193): its versions against the published ones, its cold start to the first healthy answer, its answer when
PostgreSQL stops, and the memory it and its build take. It changes no code (D15, D16).

**A person can:** see how far the API's NestJS, Express adapter and Node are behind the published ones (the head; the owner of
the next API pocket); quote the API's start time and memory with their spread (V and P002-A.Q, when an instance size is chosen;
D-221); re-run every number from the tool's commit (a reviewer).

## The API as it is (read at the tribe base dc199cf)

- [measured] `apps/api/package.json` pins `@nestjs/common`, `@nestjs/core` and `@nestjs/platform-express` at 11.2.12 and `pg`
  at 8.23.1; `package-lock.json` resolves `express` 5.2.1 and `typescript` 5.9.3. `package.json` engines: node ">=24 <25".
- [measured] Start (`apps/api/src/main.ts`): config first, failing fast (:15); `NestFactory.create` with `logger: false` (:24);
  `listen(PORT, HOST)` (:30), then one log line `listening`; SIGTERM drains and exits 0 (:39, :41). The test probe module loads
  only when `API_ENABLE_TEST_PROBE` is "1" (:19). `DATABASE_URL` is the one required key (`packages/policy/src/config.ts:6`).
- [measured] The pool (`apps/api/src/db.ts:6`): at most 10 connections, connect and query timeouts 1000 ms; an idle client's
  dropped connection is logged as `db_idle_error` instead of crashing the process (:8).
- [measured] `GET /api/health` is not rate-limited (`apps/api/src/http.ts:58`); `DB_UNAVAILABLE` is status 503
  (`packages/policy/src/index.ts:7`); every response carries an `x-correlation-id`, a UUID (`apps/api/src/http.ts:15-16`).

## Today's published versions (the aim's one read, 2026-12-12 02:24 UTC, Node v24.22.3, npm 11.19.1)

The npm registry and nodejs.org answered from this session (reachable: measured, not assumed). `npm view <package> version`
and `https://nodejs.org/dist/index.json`:

| component | installed (lockfile; `/opt/node24/bin/node`) | published |
|---|---|---|
| `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express` | 11.2.12 | 12.6.3 |
| `express` (under the adapter) | 5.2.1 | 5.3.0 |
| `typescript` (the build) | 5.9.3 | 7.0.2 |
| Node | v24.22.3 | latest 24.x v24.24.0 (7 Dec 2026, LTS); latest LTS v26.15.0 |

NestJS is one major behind, TypeScript two, Node 24 two minors. F records each gap and does not close it: an upgrade changes
`apps/api` (out of scope here). No upgrade pocket and no register entry now (ruling F1).

## Requirements

- **R1. Versions** (`evidence/P001-A.F/spike.txt`, section R1): after `npm ci` in the run's worktree, the installed versions of
  six packages (`@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`, `express`, `typescript`, `pg`), each read from its `node_modules/<package>/package.json`, and `node --version`; the published version
  and its publish date of each, read at the run's UTC time from the npm registry (`npm view <package> version` and
  `time[<version>]`) and from `https://nodejs.org/dist/index.json` (the latest 24.x and the latest LTS). A read that fails
  prints "unreachable" and its exit code only, never its error text. Success: one line per component with installed,
  published, publish date and how many majors, minors or patches behind. T004 reads each project's own support statement once
  (ruling F1): NestJS's for 11, express's for 5.x, TypeScript's for 5.9, and Node's release schedule for 24, each documented
  with its link and read date, or "not documented". TypeScript 7 is a new native compiler, so R4's build peak is for 5.9.3 as
  installed, and the note says so. The D-224 test: an installed major with no security fixes on the read date; "not
  documented" means unknown, not "no security fixes" (ruling G1).
- **R2. Start** (section R2): 10 cold starts of the built `apps/api/dist/src/main.js` on :8002 against the shared cluster, each a
  new process. For each: the seconds from just before the spawn to the `listening` line, and to the first `GET /api/health`
  that answers 200 with `db: true`; the largest gap between the starts of two health tries is printed per run, and its maximum
  over the runs as the resolution (the 2 ms sleep after a refused try is a setting; review F-E3). A run counts only if :8002
  refused a connection before the spawn, the spawned process logged `listening` before that answer and is alive after it, and
  it exits 0 within 5 s of SIGTERM; a run that fails a guard stops the tool (it is re-run, never edited). Success: the 10 values,
  their median (10 runs and the median: `docs/CLAUDE-DETAIL.md:160-161`) and spread (minimum, maximum; F's own addition) for
  both times, and the first run named apart.
- **R3. PostgreSQL stopped** (section R3): on a private throwaway 18 cluster made by the bootstrap with its own data dir and port,
  as E's restarts were (`evidence/P001-A.E/restarts.txt:2-3`). Stopping the shared cluster is forbidden: other worktrees use it
  (ruling F2). An idle drop on the shared cluster would add nothing: it is the same server binary and the same API code path.
  One API process answers 200,
  the private cluster is stopped by the bootstrap's `stop`, and three `GET /api/health` follow. Success: each answers 503 with
  `content-type: application/problem+json`, a body with `type`, `title`, `status` 503, `code` "DB_UNAVAILABLE" and
  `correlationId`, and `retry-after: 5`; the same pid is alive throughout; the count of `db_idle_error` lines is printed (0 means
  the idle-client path was not exercised, and the note says so); after the bootstrap starts the cluster again, the same pid
  answers 200 with `db: true` within 10 s; SIGTERM exits 0. One `curl -si` of the 200 and one of the 503 are printed, as the
  guide asks.
- **R4. Memory** (section R4): in each R2 run, `VmRSS` and `VmHWM` read by name from `/proc/<pid>/status` (KiB) after the first
  healthy answer, after N = 1000 more health requests, and after 2N. N: the requests go 10 at a time, the pool's maximum
  (`apps/api/src/db.ts:6`), so the pool can open every connection it may hold, and 1000 is 100 rounds of each hot path, enough
  for V8's optimising tiers to compile them [inferred], so the after-N value is a warmed state; 2N shows whether RSS still grows.
  Every one of the 2N answers must be 200 with `db: true`, or the run stops. Then the API's build: 10 clean builds (`tsc -b
  --clean` then `tsc -b` of `apps/api`, which also builds its three referenced packages, in one process), each with its seconds
  and its peak RSS read by name as `ru_maxrss` of `getrusage(RUSAGE_CHILDREN)` (KiB on Linux) in a Python wrapper that only
  waits for the compiler. This is `dist/`, the build `npm run build` makes and the only one in use today; F builds only the
  API's project and its references with the same `tsc -b` (ruling F3). Success: median and spread of each figure over its 10 runs, the after-2N minus after-N difference with
  "still growing" if it exceeds 5%, and the build's median peak as a share of C's headroom, 9303008 KiB (8.87 GiB; D-221).
- **R5. Cold, honestly, on a quiet machine:** the measuring run and its 10 builds make CPU load, so they run only when no other
  heavy job runs here, on the head's word (ruling F4); the tool prints `/proc/loadavg` at the start and end of each part.
  "Cold" is a new Node process with a warm disk cache. Each start has no compile cache (`NODE_OPTIONS`,
  `NODE_COMPILE_CACHE` and `API_ENABLE_TEST_PROBE` are removed from its environment), no earlier API process alive, and a new
  pool, so its first PostgreSQL connection is new; the server side stays warm. A colder start, with an empty page cache, is not
  reproduced: it needs a write to `/proc/sys/vm/drop_caches`, which F never makes, because it changes the whole shared machine
  (other worktrees, the CRUCIAL runs); an empty page cache is also not how App Platform starts a container, so a colder start
  here would not be the production number either [inferred] (ruling G2). The tool prints only whether that file is writable
  (`test -w`). Success: section R2's header states this
  definition, every part prints its load average at both ends, and the note labels every start figure "warm disk cache".
- **R6. The prototype's life** (D-195 :722, D-170): the tool `evidence/P001-A.F/spike.mjs` lands alone in the tool commit; the
  output's first line names that commit and `git show <commit>:evidence/P001-A.F/spike.mjs`; a fix that changes the tool is a
  new tool commit and a full re-run, never an edit of the output. The closing commit deletes only the tool. Success: after it,
  `git ls-files evidence/P001-A.F` lists only `spike.txt` and `review.md`, and the `git show` on the output's first line prints
  the tool. No `record` step, as with P001-A.D (its T005) and P001-A.C (its T010): a doc pocket has no test run to record.
- **R7. Labels and hygiene:** every claim labelled measured, documented or inferred (D-195); every command a `$ ` line followed by
  its output; the evidence masks scratch paths as `<scratch>`, the private cluster's folder as `<pgtmp>`, the loopback address
  as `<loopback>` and each UUID as `<uuid>`; API log lines are reduced to their `msg` and `code` fields. The database URL is
  passed only in the child's environment and never printed. The plan's hygiene block prints clean on the staged files.
- **R8. Records at the fold:** F's section in `reports/P001-A.md` of at most 5 lines, naming its evidence files and the simplify
  pass's numbers, ending "Next: " and the next pocket, and its report line of at most 160 characters (D-177); one line for
  `HANDOFF.md`. D-224 (or the next free id at the fold) is written only if an installed major has no security fixes on the
  read date ("not documented" is unknown and triggers no entry; ruling G1); otherwise the report line carries the gaps, says
  "support not documented" for NestJS 11 and TypeScript 5.9, and P001-A.X keeps the choice (ruling F1; row X: every finding of
  C to W has its entry or a reason). The Express finding below goes to P001-A.X with its reason line. A defect found in `apps/api` is recorded in the note and the report section with
  its owning pocket, not fixed here.

## Out of scope (what F must not do)

- No change to `apps/api` or any other code; no new production code in `scripts/`; no CI workflow; no change to D-183, D-201 or
  D-223. The shared cluster is never stopped; processes are stopped by pid, never by pattern.
- The NestJS 12 upgrade (ruling F1: no pocket now). `apps/api/tsconfig.prod.json` makes `dist-prod`, which nothing uses today;
  which build production runs is V's wiring decision, and V re-measures if it picks `dist-prod`; F runs no `dist-prod` build
  (ruling F3). Load tests, request rates and tuning; device numbers (D-195 row T).

## Tests

None: a doc pocket (CLAUDE.md section 4; D-167). The tool is checked by the review (re-run, guard by guard), not by tests.

## How success is measured

A reviewer brings the tool back with the `git show` on the output's first line, re-runs it in a new worktree of that commit and
gets the same versions and pass or fail of every guard, with times and memory inside the stated spread or explained by load;
`git diff --name-only tribe...` lists only `specs/P001-A.F/` and `evidence/P001-A.F/` before the fold.

## Measured

Support statements, each read once on 12 Dec 2026 (02:32 to 02:36 UTC), the project's own page (ruling F1):

- **NestJS 11 [documented]: not documented.** The repository's security policy
  (https://github.com/nestjs/nest/blob/master/SECURITY.md) gives only an address for reports; the docs' support page
  (https://docs.nestjs.com/support) is about funding. Neither names a supported version or an end for 11.
- **Express 5.x [documented]: supported.** https://expressjs.com/en/support/: "Only the latest version of any given major release
  line is supported"; v5.x: support start September 2024, end "ongoing"; v4.x also "ongoing". So 5.x gets fixes, in its latest
  version (5.3.0 on the read date), not in 5.2.1 as installed.
- **TypeScript 5.9 [documented]: not documented.** The repository's security policy
  (https://github.com/microsoft/TypeScript/blob/main/SECURITY.md) gives Microsoft's reporting process and names no supported
  version.
- **Node 24 [documented]: in maintenance until its end of life.** https://github.com/nodejs/Release (`schedule.json`): v24
  "Krypton", LTS from 2025-10-28, maintenance from 2026-10-20, end 2028-04-30.

The D-224 test on these (ruling G1): no entry. Express 5.x and Node 24 are inside their support; NestJS 11 and TypeScript 5.9
have no statement, which means unknown, not "no security fixes", and the report says "support not documented" for each.

**Finding (normal work) [documented]:** the installed `express` 5.2.1 lags its only supported version, 5.3.0: the 5.x major gets
fixes, but only in its latest version. Reason line for P001-A.X: "Express 5.2.1 lags 5.3.0, the only supported 5.x version
(expressjs.com/en/support, read 12 Dec 2026); the lockfile moves with the next API pocket that updates dependencies; F changes
no code." F changes neither `apps/api` nor the lockfile.

Measured figures, from `evidence/P001-A.F/spike.txt`: one run at tool commit a3c9a79, 13 Dec 2026 09:12 UTC, Node v24.22.3,
4 CPUs, on the head's word with no other heavy job running (ruling F4). Every figure is measured unless labelled otherwise.

- **R1 versions:** the run's own read gave the same published versions as the aim's read.
  - NestJS 12.6.3 (26 Nov 2026) against 11.2.12: one major behind.
  - express 5.3.0 (9 Oct 2026) against 5.2.1: one minor behind.
  - TypeScript 7.0.2 (8 Jul 2026) against 5.9.3: two majors behind.
  - pg 8.23.1: current.
  - Node v24.24.0 (7 Dec 2026) against v24.22.3: two minors behind; the latest LTS, v26.15.0, is two majors ahead.
- **R2 start, warm disk cache:** 10 cold starts, polled every 2 ms. Every guard passed.
  - To `listening`: median 0.387 s (0.295 to 0.534).
  - To the first healthy answer: median 0.414 s (0.317 to 0.577).
  - The first run (0.391 s, 0.422 s) is inside the spread: no first-run cost.
- **R4 memory, warm disk cache:** `VmRSS`, median over the 10 starts, with the range in brackets.
  - After the first healthy answer: 97,674 KiB (95.4 MiB; 96,984 to 97,828).
  - After N = 1000 requests: 129,228 KiB (126.2 MiB; 128,924 to 130,040).
  - After 2N: 132,020 KiB (128.9 MiB; 131,544 to 132,668).
  - After 2N minus after N: 2,792 KiB (2.2%), under the 5% line, so not "still growing" over this window.
  - `VmHWM` equals `VmRSS` in 28 of 30 readings. The two others are run 9, where the peak of 132,532 KiB was reached during
    the first N requests.
- **R4 build, TypeScript 5.9.3's:** 10 clean `tsc -b` builds of `apps/api` and its three references.
  - Time: median 3.49 s (3.21 to 4.17).
  - Peak RSS: median 460,422 KiB (449.6 MiB; 431,900 to 484,432), which is 4.95% of C's headroom of 9,303,008 KiB (D-221).
  - TypeScript 7's native compiler would give other figures [inferred]; F does not measure it.
- **R3 PostgreSQL stopped, on the private throwaway 18 cluster:**
  - Before the stop, the API answered 200 with `db: true`.
  - After the bootstrap's `stop`, three health requests each answered 503 in 6.2, 2.2 and 1.8 ms. Each had
    `application/problem+json`, `type`, `title`, `status` 503, `code` DB_UNAVAILABLE, `correlationId` and `retry-after: 5`.
  - One `db_idle_error` line shows that the idle-client path ran and the process survived it. Its code, 57P01, is
    PostgreSQL's admin_shutdown [documented].
  - The same pid stayed alive throughout, and answered 200 with `db: true` 0.015 s after the cluster started again.
  - SIGTERM exited 0, and the log showed `draining` then `stopped`.
- **R5 load:** every part printed its load average at both ends: 0.97 at the start, 1.52 at the highest, 1.47 at the end.
  `/proc/sys/vm/drop_caches` is writable here and was never written, so no figure comes from an empty page cache.

Defects found in `apps/api`: none. Every guard passed, and every answer had the shape the spec asks for.

What this means [inferred]: with a warm disk cache on this machine, a cold API start takes under 0.6 s and RSS settles near
129 MiB under this load. Production figures are not measured here.

## Assumptions

Each held in the run: E's shared cluster was up, the bootstrap made the private one, :8002 was free. Support statements as
read on 12 Dec 2026; published versions read on 12 Dec and again by the run on 13 Dec.
