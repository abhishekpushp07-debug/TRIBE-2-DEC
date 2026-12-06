# T8-C3x · No route oracle, part 2 · Results (2026-12-03)

Baseline `5308a5f`. Labels: **measured** (run in this session), **inferred** (from code), **guessed**.

## Change (approach and reason in freeze.md)
- `backend/server.py`: `FastAPI(redirect_slashes=False)`. Under `/api` a slash variant of a route is now unmatched,
  so the C2 handler answers the canonical 404 (REQ-35). The export redirect is its own route, so it stays (REQ-36).
- `backend/modules/platform_flags/guard.py`: `flag_gate` marker (`require_flag` sets it). On routes with a body
  field, `FlagRoute` runs the route's gates before FastAPI reads the body; a gate that raises `FlagOff` gives
  `problem_404` (REQ-37). Flag-on routes then read, parse and validate as before (REQ-38).
- `backend/modules/identity/routes.py`: `any_sign_in_on` is marked `@flag_gate` (session and refresh routes).
- Shared contract: every FlagRoute / CanaryRoute / IdentityRoute route inherits the pre-check. Only the 5 identity body
  routes have both a body field and a gate (impact.md §1). The pre-check runs inside FlagRoute's wrapper, which
  CanaryRoute measures, so canary status measurement is unchanged (**inferred**).
- `--reload` loaded the change; no restart (**measured**: live answers changed, `GET /api/` 200).

## Red → green (measured)
- Q-6 probe extended in `test_t8c2_one_404.py` to 484 probes: 158 plain, 168 with the trailing slash toggled (every
  pair, served ones included) and 158 with a malformed JSON body. Before: **149** differences. After: **0**, strict 0.
- `tests/test_t8c3x_no_oracle.py` (6 tests: JRN-14 slash and body, a raw-ASGI proof that a flag-off route makes 0
  `receive` calls, JRN-15 flag-on 422 and the export redirect). Before: 4 failed. After: all pass.

## Suites (measured)
- platform_flags 41 passed; platform_release 46 passed + 1 failed (the `frontend/yarn.lock` test, excluded by E3);
  platform_export 91 passed; integrations 24 passed; identity 37 passed (sign-in with valid bodies);
  platform_probe 4 passed; C2 + C3 + tribe5 flags + tribe3 probe + CORS tests 77 passed.
- Harness `--profile read-only`: **exit 0**, hygiene clean (246 files), after the web agent's `fd408ac`.

## Live probes on preview (measured)
- `T8-C3x/live_probes.py` → `live_probes.json`: **15/15**.
  - JRN-14: the slash variants (`/api/v1/auth/me/`, `/release/`, `/flags/`, `/aitools-link/`, `/api`) and broken JSON
    to the 5 flag-off body routes all give the canonical 404, identical to unknown apart from `instance`; no 307, no 422.
  - JRN-15: with the app version, broken JSON gets 422 `json_invalid` as before. A valid session body is processed
    (400 "That sign-in has expired"). `/api/v1/export` → 307 `/api/v1/export/` → download page 200.
- `T8-C2/live_probes.py` re-run (JRN-12, JRN-13): **20/20**. `routes_digest` is still `sha256:e598e791…`.
- Not verified here: the app UI (sign-in, tabs, Profile). Clients make no trailing-slash or bare `/api` calls
  (impact.md §5), so they are unaffected (**inferred**).
