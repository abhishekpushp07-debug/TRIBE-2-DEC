# Repository map (P001-A.B)

What every top-level path is, and what happens to it. Mapped on 8 Dec 2026 at commit dc64176. A snapshot for pocket P001-A.S4: its test was removed and the file is deleted after S4 merges (D-178), so rows for later changes (`AGENTS.md`; `NOTES.md` and `BLOCKERS.md` removed by D-177) are not added.

- **Kind:** `engine` (the first build's server code and tooling), `emergent` (left by the Emergent pod or its tester), `legacy-app` (the old app), `claude` (the master prompt and skills), `docs` (plans, books, evidence), `config` (build and lint settings).
- **Fate:** `keep` (in use as it is); `re-verify` (adopted only through a new pocket under the tests-first gate: a test first, a red log, then the smallest code, as `CLAUDE.md:289` and `CLAUDE.md:305` ask); `reference` (read for lessons, never built on); `retire` (removed once its replacement is proven, see the lightness list); `move-S4` (moved to `legacy/emergent-v1/` by pocket P001-A.S4, `CLAUDE.md:480`).
- The detail behind the engine rows (every file read, defects with lines) is the first-build audit in `plan/maps/guide/first-build-audit.md` at bab9f46 (removed from the tree by the maps fold).

## Top-level paths

| Path | Kind | What it is | Fate | Evidence |
|---|---|---|---|---|
| `.claude` | claude | The owner's skills (123 files under `.claude/skills/`), loaded in every session. | keep | `CLAUDE.md:471` |
| `.emergent` | emergent | Emergent pod settings: the pod image name, pod-local cron scripts, restore markers, the names (not values) of stripped secrets. Nothing in this container reads it. | retire | `.emergent/emergent.yml:2`, `.emergent/cron/webhook-crons:1` |
| `.gitconfig` | emergent | The Emergent bot's git name and address. Git never reads a `.gitconfig` at the root of a repository, so it changes nothing. | retire | `.gitconfig:1-3` |
| `.gitignore` | config | Ignore rules from the Emergent template (Next.js, `/build`, `.pnp`) plus `dist/`, `node_modules/` and secret-file patterns. | re-verify | `.gitignore:22-23`, `.gitignore:29` |
| `.screenshots` | emergent | One screenshot of the old app's profile screen. | reference | `$ git ls-files .screenshots` |
| `BLOCKERS.md` | docs | Open blockers (CLAUDE.md section 10, step 6). | keep | `CLAUDE.md:482` |
| `CLAUDE.md` | claude | The master prompt: rules, stack, gates, order of work. It ranks first. | keep | `CLAUDE.md:1` |
| `HANDOFF.md` | docs | Where the next session starts (step 6). | keep | `CLAUDE.md:482` |
| `HANDOVER-T21-P4c.md` | emergent | The old app's handover for its T21 P4c work (FastAPI and MongoDB era), stopped by the owner. | reference | `HANDOVER-T21-P4c.md:1` |
| `Makefile` | config | `make verify`: install, build, lint, gate, testdb, migrations, dblint, test, suite, numbers, scans, contract. Here 3 of its 12 steps pass and `testdb` was not run (the baseline below). `testdb` needs `sudo` and `apt-get`. | re-verify | `Makefile:5`, `Makefile:14-15` |
| `NOTES.md` | docs | Short builder notes: Node 24, mirrors, evidence hygiene, progress commands. | keep | `NOTES.md:1` |
| `OWNER-ACTIONS.md` | docs | Things only the owner can do (step 6). | keep | `CLAUDE.md:482` |
| `PROGRESS.md` | docs | Six-line progress entries, written only by `scripts/progress.py`. | keep | `scripts/progress.py:31` |
| `apps` | engine | The first build's server: NestJS API (`apps/api`), worker (`apps/worker`), the OIDC issuer test double (`apps/issuer`), the preview shim (`apps/shim`, in the lightness list) and a placeholder README (`apps/web`). | re-verify | `apps/api/src/main.ts:24` |
| `backend` | legacy-app | The old app's FastAPI and MongoDB server. Its `server.py` was overwritten by the preview shim (identical to `apps/shim/server.py`). | move-S4 | `CLAUDE.md:480`, `backend/server.py:1-2` |
| `benchmarks` | docs | The Benchmark Law tables: metrics, phones, gaps (CLAUDE.md section 2). | keep | `benchmarks/metrics.md:1` |
| `db` | engine | Migrations 0001 to 0007 with `.down.sql` files, test-only migrations 9001 to 9003, the runner (owner_migrator only), the database lint, the up-down-up rehearsal and disposable clones. | re-verify | `db/migrate.mjs:54` |
| `docs` | docs | `docs/books/`: the V3 books, read for every feature. The rest (`decisions`, `contracts`, `evidence` with 937 files, `events`, `storage`, `ops`, `policy`, `approvals`) is from the old app's era: reference only. | keep | `CLAUDE.md:470` |
| `e1_test_reports` | emergent | 49 JSON reports of Emergent's tester runs (iterations 13 to 61). | reference | `$ git ls-files e1_test_reports \| wc -l` (49) |
| `eslint.config.mjs` | config | ESLint for the TypeScript and scripts: only the recommended rule sets; `mobile/**` is not linted. CLAUDE.md asks for strict rules. | re-verify | `eslint.config.mjs:6-7` |
| `evidence` | docs | Proof per pocket: `tests.txt`, measurements, and the red-log ledger `evidence/redlogs`. | keep | `gate.config.json:29`, `CLAUDE.md:429` |
| `frontend` | legacy-app | The old app's React web client (port 3000 in the pod); it calls the API at `REACT_APP_BACKEND_URL`. | move-S4 | `CLAUDE.md:480`, `frontend/src/features/auth/api.js:8` |
| `gate.config.json` | config | The tests-first gate: phase P001-A, base a627e97, production paths, ledger (D-163). | keep | `gate.config.json:2-4` |
| `legacy` | legacy-app | `legacy/mobile`: the old Expo app, archived in P006 (byte-identical to the tag `legacy/tribe-21-final`, which this clone does not have). | reference | `memory/product/try/P006/report.md:4` |
| `memory` | docs | The build guide (`memory/product/TRIBE-BUILD-GUIDE/`), the first build's phase reports and evidence (`memory/product/try/`), older skills, the old PRD and web notes. | keep | `CLAUDE.md:469` |
| `mobile` | legacy-app | The first build's Expo SDK 58 app shell (P006) with the P007 sign-in core. It served the Expo preview in the pod. | move-S4 | `CLAUDE.md:480`, `memory/product/try/P006/report.md:5` |
| `package-lock.json` | config | The npm lockfile of the workspaces, installed by `npm ci`. | re-verify | `Makefile:8` |
| `package.json` | config | npm workspaces, the Node 24 pin, and one script per test layer. | re-verify | `package.json:14-16` |
| `packages` | engine | `policy` (config registry, error codes, Clock, outbound guard, rate limiter), `validators` (zod schemas), `fixtures` (test data and helpers), `contracts` (the OpenAPI document and a generated TypeScript client). | re-verify | `packages/policy/src/config.ts:5` |
| `plan` | docs | The decision register, conflicts, the progress ledger `progress.csv`, the reading maps and this map. | keep | `CLAUDE.md:482` |
| `reports` | docs | Phase reports, one per phase half (`reports/P001-A.md`). | keep | `reports/P001-A.md:1` |
| `scripts` | engine | The first build's tooling (the gate and red-log recorder, scanners, suite check, database and pod scripts) and this project's scripts (`scripts/p001/`, `progress.py`, `verify-steps.mjs`). The pod-only scripts are in the lightness list. | re-verify | `scripts/gate.mjs:10` |
| `specs` | docs | Spec Kit files per pocket: spec, plan, tasks. | keep | `specs/P001-A.A-platform-facts/spec.md:1` |
| `test_reports` | emergent | The old app's tester output and probe scripts (57 files: iteration JSON, pytest reports, Python probes). | move-S4 | `CLAUDE.md:480`, `$ git ls-files test_reports \| wc -l` (57) |
| `tests` | emergent | 27 probe scripts by the first build's tester for P002 to P004. They read `/app` paths and the preview URL, so none runs here. | reference | `tests/p004_preview_webhook.mjs:3` |
| `tsconfig.base.json` | config | Shared TypeScript settings. `exactOptionalPropertyTypes` is off; CLAUDE.md asks for strict types. | re-verify | `tsconfig.base.json:5` |

## Template questions

The six questions of guide P001 pocket B (`memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:24-29`), for the Emergent pod of the first build and for this Claude Code container.

| Q | Question | First build (Emergent pod) | Here (Claude Code container) | Evidence |
|---|---|---|---|---|
| Q1 | The supervisor programs and their commands | `backend`: `uvicorn server:app --host 0.0.0.0 --port 8001 --workers 1 --reload` in `/app/backend`; `mobile`: `yarn expo start --port 3001` in `/app/mobile`. | None: there is no supervisor. A test starts the processes it needs; on DigitalOcean, App Platform runs the API service and its PRE_DEPLOY migration job from `.do/app.yaml`, with no worker component (D-190). | `memory/product/try/P001/switch-over-adr.md:17-18`, `CLAUDE.md:238`, `$ command -v supervisorctl` (prints nothing) |
| Q2 | Which file serves `/api` on :8001 | `backend/server.py`, the preview shim (byte-identical to `apps/shim/server.py`), run by the `backend` program; it proxies `/api/*` to the NestJS API on :8002. | Not applicable here: there is no preview ingress and nothing listens on :8001. The tests start the built API on a free port. | `backend/server.py:1-2`, `$ cmp backend/server.py apps/shim/server.py` (no output: identical), `apps/shim/server.py:22`, `apps/api/test/harness.ts:7` |
| Q3 | Which folder the Expo preview serves | `/app/mobile`: the new Expo SDK 58 shell from P006 on; the old app was archived to `legacy/mobile`. | Not applicable here: there is no Expo preview. The Android app is native Kotlin, built with Gradle (the P001-A.I spike). | `memory/product/try/P006/report.md:4-5`, `memory/product/try/P001/switch-over-adr.md:82`, `CLAUDE.md:106` |
| Q4 | Ports | Ingress: `/api/*` to :8001, `/` to :3000, the Expo host to :3001 (only these reach the pod). Inside: API :8002, issuer double :8003, PostgreSQL 127.0.0.1:5432. | No port is bound until a test starts a server; each test picks a free port. PostgreSQL comes in P001-A.D. | `memory/product/try/P001/switch-over-adr.md:9-11`, `memory/product/try/P001/findings.md:111`, `apps/shim/server.py:22-23`, `scripts/pg-bootstrap.sh:22` |
| Q5 | `.env` URL keys | `mobile/.env` (managed by the platform, not in git): `EXPO_PACKAGER_PROXY_URL`, `EXPO_PACKAGER_HOSTNAME`, `EXPO_PUBLIC_BACKEND_URL`; the shim reads two of them to build the CORS list and the sign-in return routes. The old web client used `REACT_APP_BACKEND_URL`, the old server `MONGO_URL`. | No `.env` file exists or is tracked. Settings come from environment variables (the config registry); keys go into the environment's settings or DigitalOcean's app settings, never a file. | `memory/product/try/P001/switch-over-adr.md:92`, `apps/shim/server.py:62-69`, `frontend/src/features/auth/api.js:8`, `CLAUDE.md:332`, `$ git ls-files \| grep -c '\.env'` (0) |
| Q6 | `eas.json` | Absent; the rule was never to create or edit it. | Absent and not needed: the Android build is Gradle, not EAS. | `memory/product/try/P006/report.md:7`, `$ git ls-files \| grep -c eas.json` (0) |

## Lightness list

Each part is removed only once its replacement is proven, by the pocket named. For the four folders of step 4 the proof is the S4 move's before-and-after runs: the inherited checks give the same results without them (this pocket's baseline is the "before").

| Template part | Replacement to prove first | Proving pocket |
|---|---|---|
| `backend` (the old FastAPI and MongoDB server, and the shim copy at `backend/server.py`) | Nothing in the engine reads it: `make verify` steps give the same results before and after the move. | P001-A.S4 |
| `frontend` (the old React web client) | The same before-and-after proof. Phase one builds web pages only where a browser is required (`CLAUDE.md:474`), and none exists yet. | P001-A.S4 |
| `mobile` (the Expo SDK 58 shell) | The same before-and-after proof for the move. The native Kotlin app replaces it: the build path proven in P001-A.I, the app shell in P006-A.1B. | P001-A.S4, P001-A.I, P006-A.1B |
| `test_reports` (the old tester's output) | The same before-and-after proof. Tests and their output now live in `evidence/<pocket>/` (`CLAUDE.md:429`). | P001-A.S4 |
| `.emergent` (pod image, cron and markers) | This container builds and tests with no Emergent file (D-157, P001-A.A); the hosting spec `.do/app.yaml` replaces the pod (`CLAUDE.md:238`). | P001-A.V, P002-A.Q |
| `.gitconfig` (the Emergent bot's identity) | Nothing to replace: git never reads it, and commits use the session's identity. Removed with the move. | P001-A.S4 |
| The supervisor programs `backend` (uvicorn on :8001) and `mobile` (Expo on :3001) | The API starts as a plain process here, and as the App Platform API service from `.do/app.yaml`; there is no worker component (D-190, `CLAUDE.md:238`). | P001-A.V, P002-A.Q |
| The preview shim `apps/shim/server.py`, with `scripts/switch-to-engine.sh` and `scripts/rollback-legacy.sh` | `/api` reaches the API with no shim: App Platform routes it to the API service. | P001-A.V, P002-A.Q |
| The Expo preview tooling: `scripts/mobile-switch.sh`, `scripts/metro-consumer-check.sh`, `scripts/test/mobile-switch.test.mjs` | The Kotlin app's Gradle build and its own tests. | P006-A.1B |
| The Chromium "Android profile" runner: `scripts/ui-runner.mjs`, `scripts/test/ui.test.mjs`, `scripts/test/e2e/` | Compose UI tests and Macrobenchmark on the Kotlin app; device numbers come only from real phones (CLAUDE.md section 2). | P005-A.H |
| The old app's probes: `scripts/legacy-probe.sh`, `scripts/legacy-counts.py` | Nothing to replace: they probe the old app's preview URL and MongoDB. Removed with the move. | P001-A.S4 |
| The pod paths in `scripts/secret-scan.sh` (`/app/.pgdata-app.env`, `/app/mobile/.env`) | The secrets scanner reads values from the environment it runs in, and also scans the git history (the ship-safety check, `CLAUDE.md:335`). | P005-A.U |

## Inherited checks in this container (the baseline)

One run of `scripts/verify-steps.mjs` in a clean worktree of dc64176, Node 24, on 8 Dec 2026: `evidence/P001-A.B/baseline/verify-steps.md`, with every step's log. Summary:

- **Pass (3 of the 12 `make verify` steps):** `gate`, `numbers`, `contract`. Of the test layers run one by one, only `test:api-unit` passes (8 of 8).
- **`install` fails:** `mobile/package.json` asks for `expo-crypto`, which `mobile/yarn.lock` lacks, so `yarn install --frozen-lockfile` refuses (`evidence/P001-A.B/install-reason.log`). `build` then fails on the mobile core (`i18next` is not installed), and one mobile-unit test fails for the same reason.
- **`lint` fails** on 4 `no-regex-spaces` errors in `scripts/test/p001-progress.test.mjs`, this project's own file (fix queued with P001-A.PROG's review).
- **`scans` fails** on one planted canary in `scripts/test/p001-platform-facts.test.mjs`, this project's own file: a fake database URL that the secrets scanner counts (fix queued with P001-A.A's review).
- **`testdb` was not run:** it needs `sudo` and `apt-get install postgresql-15` with `/app` paths. With no database, `migrations`, `dblint`, `test:worker` (26 tests) and `test:api-integration` (57 tests) fail on the missing `/app/.pgdata-app.env`.
- **`test` and `test:harness`:** 76 tests, 71 pass, 5 fail (Emergent and React Native checks: the mobile lint over `mobile/app`, the legacy tag, the mobile package list, the issuer test that reads `mobile/.env`, the Chromium runner). `suite` fails on those 5 and on skip markers in this project's `scripts/test/p001-progress.test.mjs` (fix queued with P001-A.PROG).
