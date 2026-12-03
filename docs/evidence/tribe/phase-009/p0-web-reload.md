# P0 · Web reload: the backend contract (Tribe 9, REQ-1, REQ-2). For the web agent, 9w.

## What the web client does on load
1. Call `GET /api/v1/auth/me` with `credentials: "include"` and `x-tribe-app-version`.
   - **200:** signed in. Keep `csrf_token` from the body in memory only.
   - **401:** the access cookie (`tribe_at`, 15 min) is gone or expired. Go to step 2. Don't show Welcome yet.
2. Call `POST /api/v1/auth/refresh` with no body, `credentials: "include"`, and the headers
   `x-tribe-transport: cookie` and `x-tribe-app-version`. The browser adds `Origin`.
   - **200:** new HTTP-only `tribe_at` and `tribe_rt` cookies, and a body with `csrf_token`, `session_id`,
     `account` (masked email) and `expires_in`. No token ever appears in the body. Keep `csrf_token` in memory.
     The session is restored, so show Home.
   - **401:** the refresh cookie is gone, expired, revoked or replayed. The cookies are cleared, so show Welcome.
   - **403:** `Origin` is missing or not on the allowlist (REQ-29 of Tribe 8). This never happens from the app's own origin.
3. Send every state-changing request with the `X-CSRF-Token` header set to the session's CSRF value, as before. Without it the answer is 403.

## Why refresh doesn't need the CSRF token
A reloaded page has lost the in-memory CSRF token, and `/me` is 401 once the access cookie expires. So the CSRF-only
refresh of Tribe 8 couldn't be reached after a reload. The cookie refresh is now protected by:
- a **required** `Origin` header on the allowlist: absent, `null` or foreign origins get 403;
- the custom `x-tribe-transport` header: a cross-origin request must pass a CORS preflight, and the allowlist refuses
  foreign origins there;
- `SameSite=Lax`, `Secure`, `HttpOnly` cookies (`tribe_rt` is sent only to `/api/v1/auth`).

A CSRF token that the client does send must still match its session (403 otherwise). Every other state-changing
request still needs the CSRF header: `/api/v1/auth/signout`, and every Tribe 9 write. We rejected a JS-readable CSRF
cookie, because the web and API domains can differ and the cookie paths are `/api`.

## Proof
- In-process: `backend/tests/test_t9_p0_web_reload.py`; `modules/identity/tests/test_sessions.py` was updated.
- Live on preview: `T9-P0/live_probes.py` → `live_probes.json`.
