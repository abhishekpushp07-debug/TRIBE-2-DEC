# 0010 · Accounts and sessions I: canonical accounts, email code, Google, opaque sessions
- Status: Accepted (P1–P2 built; P3–P6 pending)
- Date: 2026-12-03 (UTC)
- Deciders: builder E1, under root's Tribe 8 brief. Related: D-02 (opaque sessions, not JWT), D-03, D-15, decisions 0007–0009.

## Decision (so far)
1. **Accounts (P1).** `identity_accounts` holds one account per person.
   - `acc_<ULID>`: never changes.
   - Unique `primary_identity`.
   - Unique canonical verified `email`: trimmed, NFC, lowercase.
   - `AGE_DECLARED`, with no birthdate.
   - **Identities:** `identity_identities`, with `_id = provider:subject`.
   - **Linking:** by verified email.
   - **Races:** they resolve to one account through unique indexes; the loser re-reads the winner's account.
2. **Email code (P2).** A 6-digit code from `secrets`, valid for 10 minutes.
   - **Storage:** only an HMAC digest, peppered with `IDENTITY_OTP_PEPPER`, which is generated in-pod and lives only in the gitignored `.env`. The code is never stored, logged or returned.
   - **Sending:** through the Tribe 7 client to provider `emergent.email`, using Emergent-managed email (Resend), with a fixed template and display name `EMAIL_FROM_NAME`.
   - **Limits:** 5 per email per hour, 20 per network address per hour, and 5 wrong codes, after which a neutral 429 with `Retry-After` is returned.
   - **Same answer for everyone:** the response is identical for known and unknown emails.
   - **Send failure:** a 503 "We couldn't send the code. Try again in a minute.", and the stored code is removed.
   - **After a correct code:** a single-use opaque ticket (digest stored, 10 minutes), for P4 to exchange for a session.
3. **Routes:** product API, in the schema, built with `CanaryRoute`, and guarded by `identity.email_otp` (and `identity.google` for P3).
   - These flags are on in preview through environment rules, together with `integrations.emergent_email`.
