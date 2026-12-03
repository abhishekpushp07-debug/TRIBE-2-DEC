# 0010 · Accounts and sessions I: canonical accounts, email code, Google, opaque sessions
- Status: Accepted (P1–P4 built; P5–P6 pending)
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
4. **Google (P3).** The Emergent-managed Google Auth flow.
   - **Server only:** the server alone exchanges the one-time `session_id` at Emergent's session-data endpoint, through the outbound client, as provider `google.signin`.
   - **Binding:** `google:<id>`, with the Google-verified email.
   - **Emergent's token** in the reply is discarded.
   - **Result:** the same single-use ticket as the email path.
5. **Sessions (P4).** Opaque sessions, as D-02 refines.
   - **Lifetimes:** access tokens last 15 minutes, refresh tokens 30 days idle.
   - **Storage:** only HMAC digests (`IDENTITY_TOKEN_PEPPER`), in `identity_tokens`. One family per device sign-in, in `identity_sessions`.
   - **Replacement pair:** derived as HMAC(pepper, label, old refresh token). The 10 s lost-response retry therefore re-derives the same pair, and no plaintext token is ever stored.
   - **Rotation:** a compare-and-set on `used_at`. A reuse after the grace window revokes the family and bumps the policy epoch.
   - **Ticket redemption:** possible again only within 10 s of the first, so N devices that send one completion share one account (CS-001).
6. **Actor context (shared contract).** `modules/identity/actor.py`.
   - **Interface:** `Actor` (`account_id`, `session_id`, `age_state`, `policy_epoch`, `via`), `ANONYMOUS`, `actor_context`, `require_actor` and `IdentityRoute`. `IdentityRoute` is the measuring route class plus auth problem responses.
   - **Freshness:** every request reads token → session → account. Nothing is cached.
   - **Native:** Bearer.
   - **Web:** HTTP-only cookies.
     - The cookies are honoured only from `IDENTITY_WEB_ORIGINS` or with no Origin.
     - A session-bound CSRF token is required on state-changing requests.
     - **Origins (REQ-29):** cookies are honoured only from the one canonical allowlist in `modules/platform_config/origins.py`, the same one CORS uses. CORS no longer allows `*` with credentials.
7. **Preview test sign-in.** `backend/tests/identity_sink.py` gives the operator and tester a sink.
   - **Limits:** preview only, and reserved test addresses only (`resend.dev`, `example.com`).
   - **Where the code goes:** printed only to the operator terminal; never stored, logged or put in evidence.
