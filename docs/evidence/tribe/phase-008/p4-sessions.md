# Tribe 8 P4 · Sessions, refresh rotation, actor context (CS-001, CS-002, REQ-4..6, REQ-13..18) [observed 2026-12-03 UTC]

## Q-2 · one account under 50 identical completions × 20 rounds: **1** (Must 1, Plan 1)
- **Method:** `test_q2_one_account_under_50_identical_completions_20_rounds`. Each round, 50 clients send the same sign-in completion (the same ticket) at once.
- **Accounts per identity:** `[1 × 20]`.
- **Created:** exactly 1 completion per round reported `created: true`.
- **Sessions:** 1000 out of 1000 returned sessions were valid (`/auth/me` = 200) for that one account.
- **Rows:** 20 accounts and 1000 sessions in the database.
- **A late retry is refused:** a mismatched retry after the 10 s ticket window gets 400.
- **Found and fixed while measuring:**
  - **The gap:** the guarantee rested on unique indexes that were only created at app startup. A process without that startup (for example in-process ASGI) produced orphan accounts.
  - **The fix:** `resolve_or_create` now ensures the indexes, idempotently, before its first write.

## Q-5 · code verify → session issued, server side, 200 synthetic runs: **p95 6.31 ms** (Must 300 ms, Plan 80 ms)
- p50 5.60 ms, p95 6.31 ms, p99 6.99 ms, max 70.87 ms (`test_q5_verify_to_session_p95`, in-process ASGI, local MongoDB).

## Behaviour proven (`modules/identity/tests/test_sessions.py`, 13 tests)
- **New account (REQ-5):** a session without the 18+ confirmation → 409 `needs_age_confirmation`. With it → 200, `created`, an `acc_…` ID, the masked email `a…@example.com`, and `age_state AGE_DECLARED`. No birthdate is stored.
- **Declined (REQ-6):** 403 "Tribe is for students aged 18 and over". 0 accounts and 0 sessions; the ticket is spent.
- **Google with the same verified email (REQ-3, JRN-6):** the same account, no 18+ step, two identities.
- **Tokens (REQ-13):**
  - Access and refresh tokens are 43-character base64url (256-bit). Only digests are stored.
  - Each session is tied to the device: `ios`, `android` or `web`.
- **Rotation (REQ-14..16, JRN-8):**
  - Two simultaneous refreshes get the identical replacement pair.
  - 4 token rows: 2 durable rows per rotation.
  - A replay after the grace window → 401. The family is revoked (`refresh_reuse`), all its tokens stop working, and the policy epoch is bumped.
- **Actor context (REQ-18):**
  - An expired, garbage or missing token → anonymous. `require_actor` → 401 `application/problem+json`.
- **Web transport (REQ-17):**
  - Two HttpOnly, Secure, SameSite=Lax cookies: `tribe_at` (Path=/api) and `tribe_rt` (Path=/api/v1/auth). The body carries no tokens; it carries a session-bound CSRF token.
  - `/auth/me` returns the same CSRF token.
  - A foreign `Origin` never rides the cookie (401).
  - A state-changing request without `X-CSRF-Token` → 403; with it → 200.
- **Flags:** with both sign-in flags off, `/auth/session` → 404.

## Preview (public URL)
- **Sign-in:**
  - `tests/identity_sink.py code <reserved test address d…@resend.dev>` issued a code (shown only in the operator terminal, not here).
  - Verify → `verified, needs_age true` → session → `acc_…`, `d…@resend.dev`, expires in 900 s, a 43-character token → `/auth/me` 200.
- **Sink safety:** it refuses non-test addresses (exit 2) and anything outside preview.
- **Configuration:** `IDENTITY_TOKEN_PEPPER` (generated in-pod) and `IDENTITY_WEB_ORIGINS` (the two preview origins) were added to the gitignored backend `.env`. Values not recorded.
