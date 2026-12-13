# P001-A.F · NestJS spike: versions, start, memory

Phase P001-A (Build), pocket F, a doc pocket (D-167) and a throwaway prototype (D-195, register :722; set C,
TRY_02_Engineering_V3, p. 23): its one tool is committed under `evidence/P001-A.F/`, then its output, then the tool is deleted in
the closing commit (D-170, register :254). No production code, no tests. Guide source:
`memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:38`. Changes a screen: no. Version 1, 12 Dec 2026, amended the same day by the head's rulings F1 to F4 and G1 to G3, and on 13 Dec by the review's fix pass (R2, 7172d94; the Measured section refilled from the run at c2b16e1, 30bb862).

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
- **R7. Labels and hygiene:** every claim labelled measured, documented or inferred (D-195); each read, build, spawn and stopped request a `$ ` line
  with its output (the health polls, the signals and the cleanup steps have none, and `npm ci` and the bootstrap print theirs
  after they end); the evidence masks scratch paths as `<scratch>`, the private cluster's folder as `<pgtmp>`, the loopback address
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

Measured figures, from `evidence/P001-A.F/spike.txt`: one run at the fixed tool commit c2b16e1, 13 Dec 2026 12:24 UTC, Node
v24.22.3, 4 CPUs (spike.txt:1-2), on the head's word with no other heavy job running (ruling F4). It replaces the run at
a3c9a79. Each figure is measured here, on this machine, not on the instance, and cites its line in spike.txt; a claim that is
not measured is labelled otherwise.

- **R1 versions:** the run's own read gave the same published versions as the aim's read [measured, here; spike.txt:10-22].
  - NestJS 12.6.3 (26 Nov 2026) against 11.2.12: one major behind [measured, here, not the instance; spike.txt:11-15].
  - express 5.3.0 (9 Oct 2026) against 5.2.1: one minor behind [measured, here, not the instance; spike.txt:17].
  - TypeScript 7.0.2 (8 Jul 2026) against 5.9.3: two majors behind [measured, here, not the instance; spike.txt:19].
  - pg 8.23.1: current [measured, here, not the instance; spike.txt:21].
  - Node v24.24.0 (7 Dec 2026) against v24.22.3: two minors behind; the latest LTS, v26.15.0, is two majors ahead [measured,
    here, not the instance; spike.txt:23-24].
- **R2 start, warm disk cache:** 10 cold starts; every guard passed [measured, here, not the instance; spike.txt:72-90].
  - To `listening`: median 0.380 s (0.336 to 0.509) [measured, here, not the instance; spike.txt:91].
  - To the first healthy answer: median 0.409 s (0.358 to 0.542) [measured, here, not the instance; spike.txt:92].
  - Resolution of the time to healthy: the largest gap between the starts of two health tries, 4.05 to 21.84 ms per run, so
    21.84 ms at most over the runs (review F-E3); the 2 ms sleep after a refused try is a setting, not the resolution
    [measured, here, not the instance; spike.txt:67, 72-90, 99].
  - The first run (0.439 s, 0.475 s) is inside the spread, the third slowest of ten [measured, here, not the instance;
    spike.txt:72]: no first-run cost stands out of the spread [inferred].
- **R4 memory, warm disk cache:** `VmRSS`, median over the 10 starts, with the range in brackets.
  - After the first healthy answer: 97,686 KiB (95.4 MiB; 97,072 to 97,904) [measured, here, not the instance; spike.txt:93].
  - After N = 1000 requests: 129,980 KiB (126.9 MiB; 129,216 to 133,912) [measured, here, not the instance; spike.txt:95].
  - After 2N: 132,630 KiB (129.5 MiB; 131,452 to 137,320) [measured, here, not the instance; spike.txt:97].
  - After 2N minus after N: 2,650 KiB (2.0%), under the 5% line, so not "still growing" over this window [measured, here, not
    the instance; spike.txt:100].
  - `VmHWM` equals `VmRSS` in 28 of 30 readings. The two others are runs 3 and 4 after N, whose peaks of 131,104 and 131,092
    KiB were reached during the first N requests [measured, here, not the instance; spike.txt:76, 78].
- **R4 build, TypeScript 5.9.3's:** 10 clean `tsc -b` builds of `apps/api` and its three references (spike.txt:29-58).
  - Time: median 3.22 s (2.93 to 3.84) [measured, here, not the instance; spike.txt:59].
  - Peak RSS: median 468,510 KiB (457.5 MiB; 455,856 to 491,356), which is 5.04% of C's headroom of 9,303,008 KiB (D-221)
    [measured, here, not the instance; spike.txt:60-61].
  - TypeScript 7's native compiler would give other figures [inferred]; F does not measure it.
- **R3 PostgreSQL stopped, on the private throwaway 18 cluster:**
  - Before the stop, the API answered 200 with `db: true` [measured, here, not the instance; spike.txt:108, 120].
  - After the bootstrap's `stop`, three health requests each answered 503 in 4.5, 2.3 and 1.8 ms. Each had
    `application/problem+json`, `type`, `title`, `status` 503, `code` DB_UNAVAILABLE, `correlationId` and `retry-after: 5`
    [measured, here, not the instance; spike.txt:124-128].
  - One `db_idle_error` line shows that the idle-client path ran and the process survived it [measured, here, not the
    instance; spike.txt:146]. Its code, 57P01 (spike.txt:147), is PostgreSQL's admin_shutdown [documented].
  - The same pid stayed alive throughout, and answered 200 with `db: true` 0.010 s after the cluster started again [measured,
    here, not the instance; spike.txt:146].
  - SIGTERM exited 0, and the log showed `draining` then `stopped` [measured, here, not the instance; spike.txt:147].
- **R5 load:** every part printed its load average at both ends: 0.37 at the start, 1.56 at the highest (the end of the builds
  and the start of the starts), 1.47 at the end [measured, here, not the instance; spike.txt:6, 62, 66, 150].
  `/proc/sys/vm/drop_caches` is writable here and was never written, so no figure comes from an empty page cache [measured,
  here, not the instance; spike.txt:3-4].
- **The spread depends on the machine's load (review F-E5):** the ranges above come from a run at a load average of 0.37 at its
  start to 1.47 at its end, 1.56 to 1.51 over the 10 starts [measured, here, not the instance; spike.txt:6, 66, 101, 150]. A
  reviewer's re-run, not committed [measured by the T006 reviewer, here, not the instance; its output is not in the repository,
  and `evidence/P001-A.F/review.md` keeps some of them] (13 Dec 2026, the earlier tool a3c9a79), at a load average of 3.1
  to 3.2 over its starts (its builds ran from 0.43 to 3.14), gave: to healthy 0.394 to 0.538 s (median 0.425); `VmRSS` after
  the first healthy answer 97,364 to 98,856 KiB, after N 127,424 to 137,396 KiB (median 132,648), after 2N 130,060 to 139,848
  KiB (median 135,248), 2N minus N 2.0%; build 3.55 to 4.29 s (median 3.98), peak 454,536 to 485,684 KiB (median 467,402,
  5.02%). Its median times are higher, and its RSS ranges wider (after N about twice as wide); its build peak's range is not. Load is the likely cause of
  the slower times [inferred]; that it also widens the memory range is a weaker inference from these two runs [inferred].

Defects found in `apps/api`: none. Every guard passed, and every answer had the shape the spec asks for.

What this means [inferred]: with a warm disk cache, here, not the instance, a cold API start took under 0.6 s in both runs (at
most 0.542 s and 0.538 s to healthy), and `VmRSS` after 1000 to 2000 health requests lay between 124 and 137 MiB in both,
still 2.0% higher at 2N than at N in each; neither run shows where it settles. Production figures are not measured here.

## Assumptions

Each held in the run: E's shared cluster was up, the bootstrap made the private one, :8002 was free. Support statements as
read on 12 Dec 2026; published versions read on 12 Dec and again by the run on 13 Dec.
