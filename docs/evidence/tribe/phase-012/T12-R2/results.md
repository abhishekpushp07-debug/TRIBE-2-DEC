# T12-R2 · three repairs (independent T12-A, iteration 33): results

## Item 1: the fence CLI works out its own environment
- **New:** `platform_config/environment.py`, the one shared function. `platform_flags.guard.environment()` delegates to it; the server still reads its process env (`APP_URL`, set by its supervisor entry).
- **`resolve_for_cli()`** reads, in order: the process env (always wins), `backend/.env`, then the backend program's own `environment=` line in the supervisor config, which is where the running server gets `APP_URL`.
  - It exports the value it finds, so every later reading agrees.
  - If no source names preview or production, it refuses: "can't tell whether this is preview or production … Set APP_URL …".
- **`platform_api/fence.py`** resolves the environment first, including for `status`.
- **Clean shell** (`env -i PATH=… HOME=…`) on preview: `fence status` exit 0. `fence disable me --expires-in 5m` gives exit 0 with `"environment": "preview"`, then `/me` → 503. `fence clear me` gives exit 0, then `/me` → 401 (served again).

## Item 2: declared hidden routes are in the contract
- **`contract.served()`** = the public OpenAPI plus `x-hidden`: the `include_in_schema=False` routes a client declares, with their shapes. `operations()` and `diff()` cover both sections. The served `/api/openapi.json` is unchanged and still has no hidden path.
- **`integrations/routes.py`:** `aitools-link` gains a documentation-only `response_model` (`{url: string}`); its behaviour is unchanged.
- **N-1:** the route had no other change since `73ecaa2` (`git diff 73ecaa2 HEAD` was empty for `integrations/`). So the T11-C1 contract got the same `x-hidden` section.
- **Clients:** `mobile/src/contract/api-use.json` now declares `GET /api/v1/integrations/aitools-link` (requires `url`) as checked. `web-use.json` is for the web agent.

## Item 3: the deprecation notice never covers navigation
- `DeprecationFrame` is an inline banner. It takes the top safe area, and everything below (the stack, its header and Back button, title and tabs) gets a top inset of 0.
- It is still dismissible and still shown once per session (memory only); the UI stays plain (D-35).
- **Visual check (Expo web preview, `EXPO_PACKAGER_PROXY_URL`, 390×844):** I temporarily set the start state to deprecated, without committing it. The banner sat at y 0–45 above the email screen's header; the header's first button was the banner's own Dismiss, and the Back button sat below the banner. Dismiss removed it (count 0). The temporary change was reverted.
- **Correction:** the "preview bundle loads" lines in T11-P4 and T12-P4 came from `localhost:3000`, which serves the web `frontend/`, not the Expo app. The Expo web preview loads correctly, as checked here.

## Results
| Check | Result |
|---|---|
| `tests/test_t12_r2_repairs.py` | 4 passed. It covers source order, refusal, the clean-shell subprocess, `x-hidden` in the snapshot but not the served schema, mobile parity vs N-1, and removed field or path in `x-hidden` caught |
| Regression: Tribe 5, 8–12 + CORS + flags + release + integrations suites | **317 passed**. Harness `read-only` exit 0; `routes_digest` unchanged |
| Mobile | tests 40/40, `tsc` 0, eslint 0 |
| `contract check` | 0 findings |
