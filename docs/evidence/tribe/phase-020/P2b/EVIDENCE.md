# T20 P2b · Account notices, appeals and the lane A console screen (Expo; CS-137; REQ-173-REQ-175; JRN-122)

Labels: **measured**, **inferred**, **guessed**.

## Built (Expo only, no backend change)
- **Profile → Account notices** (`app/account-notices.tsx`, `notices-screen.tsx`):
  - Each notice shows the action, the reason label, the decision date (IST) and "Appeal by <date, time> IST (Nd Nh
    left)". The last moment is shown, because the window is half-open.
  - The Appeal form has a statement with an NFC code-point counter (/1000).
  - The status shows as Submitted, In review, Upheld or Reversed, with its date.
  - `409 appeal_window_closed` has its own message.
  - Loading, empty, error with Retry, and Show more (T11 cursor).
- **Retry keeps its key:** the Submit passes its own Idempotency-Key. `authed()` gained an optional `idempotencyKey`.
  After a timeout, a network failure, a 5xx or an in-flight 409, the next Submit reuses it (`nextKey`); any other
  answer gets a fresh key.
- **Inline notice** (`notice-inline.tsx`) on my own Profile:
  - Shown while a restriction is still open to appeal or under appeal (Submitted or In review).
  - Inline in the column under the DeletionBanner, with no overlay.
  - Links to Account notices.
- **Console:**
  - Lane A ("Appeals") appears in the queues. Claim next sends `severity A` to `/moderation-appeal`.
  - The appeal screen shows the original decision, the evidence snapshot and the appellant's statement.
  - Uphold or Reverse comes from the server vocab, with a reason picker, an optional note and a confirm step.
  - Each 409 has its own message (`restricted_by_policy` says a lead must decide), and the choice is kept across
    the reload.
  - Any 404 goes back to the queues with "This case is no longer yours". The claim is renewed and released like
    the report case screen.
- **Strings:** 42 new keys in English and Hindi, with no final "." or "।". All are in `requiredHindi`.

## Proofs (measured)
- **node:test:**
  - `appeals.test.mjs`: 10 tests, 10 passing. They cover IST dates, the appeal-by moment, the countdown,
    formatting, the inline rule, the 409 and 404 mapping, the kept choice, the key reuse, copy and testIDs.
  - All mobile tests: 92 passing, 0 failing.
- **Static checks:** `tsc --noEmit` is clean. eslint shows 0 errors and 2 warnings, both in the existing vendor
  file `noble-ed25519.ts`.
- **Screenshots:** 18 here (`en-01` to `en-09`, `hi-01` to `hi-09`) on the Expo web preview at 390 px. Hindi uses
  `navigator.languages = hi-IN`. Only `04-409-window-closed-mock` uses a mocked answer (Playwright route
  intercept); everything else is real.
- **Seed:** through the real API. Four synthetic accounts (B, O, M, R): R reported B, a moderator grant for M
  decided `hide_profile`, and B appealed in the app. O (moderator, lanes incl. A, not excluded) claimed and
  reversed in the app, giving outcome `reversed`, effect `unhidden`.
- **Email codes:** 3 (B twice, O once).
- **Cleanup:** all grants revoked (staff list empty), 4 accounts deleted with the shared helper, safety
  collections at 0, open DLQ 0, 0 synthetic orphan profiles.
