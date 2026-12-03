# Tribe 8 P5 · Sign-out and revocation (CS-003, REQ-19..21) [observed 2026-12-03 UTC]

## Q-3 · seconds from sign-out until the revoked session's requests and sockets are refused: **0.487 s** (Must 5 s, Plan 1 s)
5 timed runs on the **public preview URL** (wss through the ingress):

| run | sign-out | next request | request refused after | socket's last message | close code | socket closed after | reconnect |
|---|---|---|---|---|---|---|---|
| 1 | 200 | 401 | 0.081 s | signed_out | 4401 | 0.466 s | closed 4401 |
| 2 | 200 | 401 | 0.085 s | signed_out | 4401 | 0.487 s | closed 4401 |
| 3 | 200 | 401 | 0.076 s | signed_out | 4401 | 0.473 s | closed 4401 |
| 4 | 200 | 401 | 0.097 s | signed_out | 4401 | 0.465 s | closed 4401 |
| 5 | 200 | 401 | 0.078 s | signed_out | 4401 | 0.481 s | closed 4401 |

- **In process** (`test_q3_revocation_seconds_5_runs`): the request is refused in ≤ 0.013 s and the socket closes in ≤ 0.493 s.
- **Why under 0.5 s:** the request is refused on its next read, because nothing is cached. The socket closes on its next 0.5 s epoch poll.

## CS-003 race (REQ-20): a reconnect and a sign-out sent at the same moment, 10 iterations on preview
- **All 10:** refused with 4401. 0 sockets stayed open. The latest close came 0.281 s after the sign-out returned.
- **Why it holds:** a socket authorizes from the database on connect, never from a cached decision. A socket that did authorize just before the sign-out committed is closed by the epoch poll.
  - The in-process test shows this: a socket opened before sign-out receives `signed_out` and closes with 4401.

## Behaviour proven (`modules/identity/tests/test_signout.py`)
- **Sign-out (`POST /api/v1/auth/signout`):** 200 `{"status":"signed_out"}`.
  - The session's access and refresh tokens → 401 at once, and its socket closes with 4401.
  - The account's `policy_epoch` goes 0 → 1.
  - **The other device:** same account, its own session. Its socket gets `epoch`, re-checks and **stays connected**, and its requests stay 200 (CS-003: "other devices keep access").
- **Reconnect** with the revoked token → 4401. **Refresh** with the revoked family → 401.
- **Web:**
  - The socket authenticates from the HTTP-only cookie, from an allowed origin only. A foreign origin with the same cookie → 4401.
  - Sign-out by cookie without `X-CSRF-Token` → 403. With it → 200, and the cookies are cleared (`Max-Age=0`).
- **Flags off:** both sign-in flags off → the socket closes with 4404.
- **Logs (REQ-21):** for the whole flow, at INFO, with `identity.*` at DEBUG, the captured logs contain none of the 4 tokens, none of the codes, and no unmasked email.
- **Socket contract:** `/api/v1/auth/live` (WS).
  - **Auth:** the first message `{"type":"auth","access_token":…}` within 5 s, or the cookie on web. Tokens are never put in the URL.
  - **Messages:** `ready`, `epoch` and `signed_out`. Close codes: 4401 (signed out) and 4404 (off).
  - **Measuring route class:** it does not apply to WebSocket routes. This route is declared in `added_routes.py` as `WS`, not in the schema.

## Suite stability fix before the pause (root's deploy request) [2026-12-03 UTC]
- **Symptom:** the full suite failed 1–3 random tests per run, with `AutoReconnect: connection closed`.
- **Root cause:** the shared mongod hit its 1024 open-file limit and was restarted by its supervisor. Its log reads "Too many open files … errno 24". Two things in the identity tests drove it there:
  - they created and dropped a database for every test, and every collection and index is a file;
  - they leaked motor connection pools.
- **Fix (identity tests only):**
  - one database per xdist worker, emptied around each test instead of dropped;
  - the previous app's clients are closed;
  - a pool of 8 connections for the 50-concurrent tests.
- **After the fix:** 5 consecutive full runs, each 305 passed. The mongod PID stayed the same throughout, so no restart, and its open-file peak was 450–831.
- **Still open (outside REQ-26, reported to root):** other modules' tests still create one database per test. The headroom under 1024 is thin.
