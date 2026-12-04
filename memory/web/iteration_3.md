# Web iteration 3 (phase-11w): Tribe 11 P4 client behaviour (mirrors Expo e08ad27)

## What changed (one commit; no UI layout or style changes, D-35)
- **`frontend/src/features/auth/retry.js` (new):** a line-for-line JS copy of `mobile/src/features/auth/retry.ts`.
  - `newIdempotencyKey`: 32 characters from `[A-Za-z0-9_-]`.
  - `retryWaitMs` / `withRetry`: retries a 429/503 shed (`rate_limited`, `overloaded`) or a 409 `idempotency_in_progress` after Retry-After (≤ 10 s) plus 0–50 % jitter, at most 2 times.
  - A network failure is retried after 500 ms plus jitter, except on `/email/request` and `/methods/email/request`.
- **`api.js` `call()`:** every non-GET request gets an `idempotency-key` (the caller's key if given), reused on every retry.
  - It reads `retry-after` and `code`, and returns `problem.busy` when the last answer was still a shed.
  - A replayed answer has the stored status and body, so a replayed success is simply a success.
- **`session.js` `authed()`:** one key per user action, reused on the replay after a 401 refresh.
- **`flow.js` `message()` / `manage.jsx` `problemKey()`:** `busy` maps to `common.tryAgainMoment`. The new string came from re-running `gen-shared.mjs`.
- **`scripts/__tests__/retry.test.mjs` (new, 4 tests; 20 in total):** the web policy equals mobile `retry.ts`. Node 24 imports the `.ts` directly. It covers constants, keys, 2,880 `retryWaitMs` cases, 6 `withRetry` scripts, and the en/hi string.
- The Expo behaviour is mirrored exactly: there are retries only when the problem `code` is a busy code (as the real server sends from `platform_api/budgets._problem`), not on any bare 429.

## Evidence: `docs/evidence/web/phase-11w/run_11w.py` → `results/checks.json`
- **Sign-in:** `e1_tests/t10c.ticket()` product tickets redeemed by the browser's `POST /session`. 0 sink codes; the synthetic account is deleted via `devhelp.delete_account`.
- **P1 (lost response):** the first rename reaches the server, then its connection is reset. The retry carries the same key and gets 200 with `Idempotent-Replayed: true`; the UI shows the name and no error.
- **P2 (429 shed):** rename is stubbed to the exact server body. With Retry-After 1 (en/hi) and Retry-After 3 (en), there are 3 tries with the same key, each gap ≥ Retry-After, then the shared message. The label is unchanged.
- **P3 (every action):** each state-changing action carries one distinct 32-character key, and GETs carry none. The methods endpoints are MOCKED (adding an email needs a code).
- **Harness lesson:** reload before each stubbed run. A pending retry timer from the previous run otherwise reaches the real server after unroute.
- `memory/web/commit_log.md` was not updated this phase (outside the allowed paths); this file records the commit.
