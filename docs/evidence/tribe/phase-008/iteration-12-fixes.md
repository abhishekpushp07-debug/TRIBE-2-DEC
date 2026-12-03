# Tribe 8 · Fixes after the independent test run (iteration 12) [2026-12-03 UTC]

Report: `test_reports/iteration_12.json`.
- **Covered:** API journeys JRN-3…JRN-11 on the live preview, UI journeys JRN-1…JRN-4 at 390 px, the backend suite, the harness, and mobile tsc and tests.
- **Result:** everything passed except the items below.

## Fixed
1. **The wrong-code limit could be raced (REQ-8, medium).**
   - **Before:** `verify_code` read the counter, checked it, compared, and then incremented. 15 parallel wrong guesses got 6 comparisons in 2 of 3 runs.
   - **Now:** one attempt is spent atomically (`find_one_and_update`, `wrong < 5`, `$inc`) *before* comparing. A correct code also spends an attempt and is then deleted.
   - **On preview** (3 runs, 15 parallel wrong guesses each): **5 × 400 and 10 × 429 every time**. The right code afterwards → 429 `limited`.
   - **In process:** `test_15_parallel_wrong_guesses_get_at_most_5_comparisons`. The right code after 4 wrong ones still works.
2. **The request limits had the same check-then-insert race.**
   - **Now:** the record is inserted first, then counted including itself. Over the limit, the record is removed and the request refused. Concurrency can only over-refuse.
   - **Test:** 12 parallel requests for one email → at most 5 sent, and every other answer is 429.
3. **Provider throttling.**
   - **Before:** a provider 429 was retryable, so the outbound client retried it 3 times within about 300 ms.
   - **Now:** a provider 429 is not retried. Any other failed send gives 503 "We couldn't send the code. Try again in a minute."
   - **Quota:** a failed send no longer spends one of that address's 5 codes per hour, because the email record is removed. The network-address record stays, so abuse is still bounded.
   - **Test:** 6 failed sends, then 5 successful ones.
4. **Expired code vs wrong code.**
   - Problem responses now carry a `reason`: `code_wrong`, `code_expired`, `limited` or `send_failed`.
   - The code screen shows "That code has expired. Send a new code" for an expired or used code, and "That code isn't right…" only for a wrong one.
5. **The under-18 message was a dead end.** It now has a "Back to start" link to Welcome. The message itself is unchanged.
6. **A flaky identity test.**
   - **Cause:** flag rules are ordered by `created_at`, which has millisecond precision. A test override written in the same millisecond as the fixture's rule tied with it, so the winner was arbitrary.
   - **Fix:** the tests override through `set_flag`, which waits 2 ms first.
   - **For root:** `platform_flags` could break ties by `_id` (outside this boundary).
7. **Tester files** under `/app/tests/` were deleted. Their checks are covered by `backend/modules/identity/tests` and the live scripts recorded in the P5 evidence.

## Recorded, not changed (for root)
- **Cookie `SameSite` on preview.** The server sets `SameSite=Lax`, but through the preview ingress the browser receives `SameSite=None; Partitioned`: the platform edge rewrites it.
  - The CSRF token and the Origin allowlist still hold, as the tester confirmed.
  - Production must be checked after the next deploy.
- **The per-network-address limit key.** It is the first `X-Forwarded-For` entry, which a client can prefix.
  - **Measured on preview:** a request carrying a forged XFF entry reached the backend with 4 entries, so the edge appends 3 hops.
  - Picking an entry by hop count without knowing the production topology could put every user into one bucket. So it is left as is: the per-email limit (5 per hour) and the per-code attempt limit (5) are the binding protections.
  - **Proposal:** measure production's hop count, then key on the entry at that position.
- **The operator sink shares one 20-per-hour network-address bucket (`operator-cli`)** across testers. This is intentional, so the sink cannot be used to flood.
- **Test accounts:** iteration 12 created a few accounts on reserved `resend.dev` test addresses. They remain, because there is no account deletion yet.

## Checks
Full suite 332 passed. Harness read-only 0. Mobile tsc 0, tests 31 pass, 0 fail.
