# Tribe 11 — Journeys

- **JRN-1** (P1)
  - steps: Rename a device with an `Idempotency-Key`, then repeat the same request 5 times, including 3 sent at once.
  - expected:
    - One rename happens.
    - Every repeat returns the same status and body, with `Idempotent-Replayed: true`.
- **JRN-2** (P1, race)
  - steps: Send the same key with a different label after a simulated timeout.
  - expected:
    - The answer is `409 idempotency_conflict`.
    - The label is still the first one.
- **JRN-3** (P1)
  - steps: Send the same mutations without the header.
  - expected: They behave exactly as today. Old clients are unaffected.
- **JRN-4** (P2)
  - steps: Page the Devices list for 120 sessions with page size 50, inserting new sessions between page requests.
  - expected:
    - No duplicates and no skipped existing items.
    - The new sessions show on the next first page.
- **JRN-5** (P2, security)
  - steps: Edit a cursor's bytes, reuse account A's cursor as account B, change the filter, and use an expired cursor.
  - expected:
    - Each answers `400 invalid_cursor`.
    - None of them ever returns another account's items.
- **JRN-6** (P2, mixed versions)
  - steps: Use a Tribe 9 format devices cursor.
  - expected: It is still accepted until it expires.
- **JRN-7** (P3)
  - steps:
    1. Saturate a protected read route at 2× its cap.
    2. At the same time, start sessions, sign out and lock an account.
  - expected:
    - The extra protected requests get `503` with `Retry-After` straight away, with no queue build-up.
    - The priority routes stay within Q-4.
- **JRN-8** (P3)
  - steps:
    1. Exceed one actor's rate budget.
    2. Send a body bigger than the limit.
    3. Make a handler pass its deadline.
  - expected:
    - The answers are `429` + `Retry-After`, `413` and `504`, all in the canonical problem shape.
    - The other actors are unaffected.
- **JRN-9** (P3, campus NAT)
  - steps: 300 synthetic actors behind one IP each make normal calls.
  - expected: All of them are served. Only an actor over its own budget gets 429.
- **JRN-10** (P3, trusted IP)
  - steps: Send email code requests with a spoofed first `X-Forwarded-For` entry.
  - expected:
    - The per-IP identity limit counts the real right-most trusted hop.
    - Spoofing cannot dodge the limit or charge someone else.
- **JRN-11** (P4)
  - steps: In Expo, rename a device while the first attempt is made to fail.
  - expected:
    - The app retries once with the same key, and one rename happens.
    - On a 429, the app waits for `Retry-After` and then shows "Try again in a moment".
- **JRN-12** (regression)
  - steps: Run the Tribe 8, 9 and 10 suites, the canonical 404 probe, the mixed-version check and the harness.
  - expected: All pass, and `routes_digest` is unchanged (no new routes).
