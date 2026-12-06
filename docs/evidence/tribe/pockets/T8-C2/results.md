# T8-C2 · One 404 shape · Results (2026-12-03)

Baseline `1e99a3e`. Labels: **measured** (run in this session), **inferred** (from code), **guessed**.

## Change
- `backend/server.py`: one handler `api_not_here` + one `app.add_exception_handler(StarletteHTTPException, …)`.
  Under `/api` (path `/api` or `/api/…`), status 404 or 405 → `platform_flags.guard.problem_404(path)` (no copy of the
  body). Every other status → `fastapi.exception_handlers.http_exception_handler` (FastAPI's own default).
- Backend `--reload` picked it up; no restart was needed (measured: live unknown path answered problem+json at once).

## Red → green (measured, `tests/test_t8c2_one_404.py`, `-n 0`)
- Before the handler: 14 failed, 5 passed. Q-6: 117 of 158 probes differed.
- After: 19 passed. Q-6: 158 probes over 30 `/api` routes × 6 methods (10 served pairs excluded): **0 differences**.

## Q-6 detail (measured)
- Meter as written (`instance` ignored): **0**.
- Stricter variant (`instance` key must be present in both): **9**, all under `/api/v1/integrations/webhooks/`
  (`{provider}` × GET/POST/PUT/PATCH/DELETE and `test.webhook` × GET/PUT/PATCH/DELETE). Cause:
  `modules/integrations/webhooks.py:94` returns its own problem 404 without `instance`. Outside the C2 boundary;
  pinned in the test as `STRICT_RESIDUAL` so any new difference fails.

## REQ-34 parity, baseline tree vs current tree, in-process (measured)
- 15 synthetic requests (401 ×5, 400, 422 ×5, flag-off webhook 404, CORS preflight allowed + refused, `GET /api/`):
  status, content-type, CORS header and body **byte-identical** (`diff` empty).
- 403 and 429: not reachable without a session / without sending real codes. Built by identity's own `problem()`
  from non-`HTTPException` errors, so they never reach the handler (**inferred**). A direct handler test proves every
  `HTTPException` with 400/401/403/409/422/429/500/503 gets FastAPI's default response (**measured**).
- `routes_digest` before and after: `sha256:e598e791…877880` (**measured**, live); the handler adds no route.

## Live probes on preview (measured): `live_probes.py` → `live_probes.json`, **18/18 pass**
- JRN-12: unknown path; flag-off `aitools-link` and `auth/me`; `POST /api/v1/release`; `POST /api/v1/auth/me`;
  `HEAD /api/v1/release`; `PUT /api/`; `DELETE /api/v1/flags`; `GET /api/v1/auth/signout` (flag on, wrong method);
  `GET /api/v1/probe/ping` (plain handler 404): all 404 problem+json, identical to unknown apart from `instance`,
  no `Allow`, no `detail`.
- JRN-13: `GET /api/`, `/api/v1/release` (digest unchanged), `/api/openapi.json`, `/api/docs` = 200; CORS preflight
  from the Expo web origin and the backend origin echoed with credentials; 401 and 422 shapes as before.
- JRN-13 "sign-in, five tabs, Profile in Expo and web": **not verified here** (backend-only pocket). No client reads
  `.detail` or 405 (impact.md §3), so unaffected (**inferred**).

## Suites (measured)
| Run | Result |
|---|---|
| `modules/platform_flags/tests` | 41 passed |
| `modules/platform_release/tests` | 46 passed, 1 failed (lockfile test, fails at baseline too) |
| `modules/integrations/tests` | 24 passed |
| `modules/identity/tests` | 37 passed |
| `modules/platform_export/tests` | 72 passed, 19 failed: 18 `test_no_slash` (caused by C2), 1 `test_harness_unchanged` (fails at baseline too) |
| `modules/platform_probe/tests` | 4 passed |
| `tests/` probe journeys + harness + C2 + CORS | 77 passed, 3 failed (hygiene, fail at baseline too) |
| Harness `--profile read-only` | exit 3 now **and at baseline**: every check passes or denies as designed (`api.unknown_route_denied` = expected denial, canonical 404); exit comes only from hygiene hits in `docs/evidence/web/phase-8w/` (web mirror evidence, committed in `79580d8`) |
| Full backend suite (once) | 367: 343 passed, 24 failed = 18 `test_no_slash` (C2) + 5 that fail at baseline + 1 `e1_tests/test_tscheck_integrations_ops.py::test_status_command_shows_full_entries` (CLI status output, no HTTP; unrelated, **inferred**) |

"Fails at baseline too" = rerun in a temporary worktree of `1e99a3e` with the same result (**measured**).

## Needs a ruling (outside the freeze)
1. `modules/platform_export/tests/test_no_slash.py:26` compares `r.content == unknown.content`; the canonical body
   carries `instance` = path, so 18 cases fail. Proposed: compare `tests.not_here.shape(r, strict=True)`.
2. `modules/platform_release/rehearsal.py:137` waits for a non-problem 404 after the revert step; it now never comes.
3. `modules/integrations/webhooks.py:94`: 404 without `instance` (Q-6 strict = 9).

## Residual route oracles, same class, outside the Q-6 meter (measured, live; unchanged by C2)
- Trailing slash: `GET /api/v1/auth/me/` and `/api/v1/release/` → 307 to the real path; `/api/v1/__nonexistent__/` → 404
  (Starlette `redirect_slashes`).
- Malformed JSON body on a flag-off POST route (`/api/v1/auth/email/request`) → 422 `json_invalid`; unknown → 404
  (FastAPI parses the body before the flag dependency). REQ-34 keeps 422 as is, so this needs its own ruling.

## Follow-up after E3's D-33 rulings (freeze widened by 3 recorded rulings)
- `integrations/webhooks.py`: the unknown-provider 404 is `problem_404(request.url.path)`. Q-6 strict: 9 → **0**
  (measured); the `STRICT_RESIDUAL` pin is gone and the Q-6 test asserts both variants are 0.
- `platform_release/rehearsal.py`: the "reverted code served (route gone)" step waits for `routes_digest` from
  `GET /api/v1/release` to return to its value read just before the dummy commit; no response-shape check. Proof
  (measured, `test_rehearsal_route_gone_is_proved_by_the_digest_not_the_shape`): the digest differs with the dummy
  router and returns without it, while the flag-off and the gone route give the same canonical 404. The rehearsal
  itself was not run (it commits and reverts).
- `platform_export/tests/test_no_slash.py`: compares `shape(r, strict=True)`; the other assertions are kept.
- Suites (measured): `test_t8c2_one_404.py` 20 passed; integrations 24 passed; platform_export 90 passed + 1 failed;
  platform_release 46 passed + 1 failed (both of these fail at baseline too, see below). Live probes **20/20**
  (two webhook rows added).

## Baseline failures: root causes (diagnosed, not fixed)
- `platform_release/tests/test_closeout.py::test_hidden_route_declarations_and_untracked_lockfile_reporting`: it expects
  `frontend/yarn.lock` to be untracked, but `79580d8` (fork) tracks it (`candidate.lockfiles` → tracked True). Owner:
  platform_release close-out (T8-REQ28 / Tribe 6). **measured**
- `platform_export/tests/test_export.py::test_harness_unchanged[args0-0]`, `tests/harness/test_runner.py::test_full_read_only_run`,
  `tests/harness/test_hygiene.py::test_cli_scan_of_repo_evidence_is_clean`: the harness or hygiene exit is non-zero
  because of the 46 hygiene hits in `docs/evidence/web/phase-8w/`. **measured**
- `tests/test_tribe3_probe_journeys.py::test_jrn9_no_secret_values_in_docs_or_runs`: the current pod's env values
  (preview host names) appear in the same phase-8w files. **measured**
- The phase-8w hits are 18 `url` and 28 `env_value`, and the env values are only `EXPO_PACKAGER_HOSTNAME`,
  `EXPO_PUBLIC_BACKEND_URL`, `EXPO_TUNNEL_SUBDOMAIN` and `REACT_APP_BACKEND_URL`. The URL hosts are the current and
  pre-fork preview hosts, loopback, `aitools.example.org` and `auth.emergentagent.com`, whose only query is
  `redirect=<pre-fork preview origin>`. A scan for tokens, cookies, JWTs, emails and 6-digit codes finds nothing: the
  6-digit numbers are throughput, colour, size and run-id values, and `tribe_at` appears only as a runtime variable.
  **measured**
- Owner: web mirror evidence (`e1_web_frontend_dev`). The files are in git only through the squashed `79580d8`. The
  current pod's host names in them mean the lines were written or rewritten at or after the fork. **inferred**
