# Tribe 8 P1 · Account model and the one-account race (CS-001, REQ-1..6) [observed 2026-12-03 UTC]

- **Code:** `backend/modules/identity/accounts.py`.
- **Accounts:** `identity_accounts`.
  - `_id = acc_<ULID>`: Crockford base32, a 48-bit millisecond time plus 80 random bits. It never changes.
  - Unique `primary_identity`.
  - Unique `email` when present: the canonical verified email (trimmed, NFC, lowercase), applied once on write.
  - `age_state = AGE_DECLARED`, with no birthdate field.
  - `policy_epoch`.
- **Identities:** `identity_identities`, with `_id = "<provider>:<subject>"`, unique. `email_otp` uses the canonical email as its subject; `google` uses the Google subject.
- **Linking (REQ-3):** a Google identity whose verified email matches an account's email links to that account. No second account is created.
- **18+ (REQ-5/6):** a new person who hasn't confirmed gets `AgeRequired`, and nothing is written (0 accounts, 0 identities). An existing person is not asked again.
- **Race (REQ-4, CS-001):** 2 and 20 concurrent identical completions each produce **exactly 1 account, 1 identity, 1 `created=true`**, and every caller gets the same account ID. This holds for the email path and the Google path (no email).
  - Both cases rely on unique indexes, and the loser of a race re-reads the winner's account.
- **Masking (REQ-21 helper):** `mask_email` gives `a…@example.com`.
- **Tests:** `modules/identity/tests/test_accounts.py`, 6 passed, on throwaway databases under the quiet-db lock.
- **Not done yet:** this is the model only. No route exists yet; the sign-in routes come in P2–P4.
