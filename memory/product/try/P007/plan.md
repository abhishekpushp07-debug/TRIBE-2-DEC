# P007 working plan (so work can resume after any interruption)

The gate's phase is P007 and its base is `f31d811` (first commit `0e11b17`). Tests come first in every pocket: `node scripts/redlog.mjs record P007-<X> --covers <files> -- <test>`.

## Design
- **Migration** `db/migrations/0005_accounts.sql` with its `.down.sql`. Tables:
  - `app.accounts`: id, issuer, subject, email, status check (active, locked, closed), session_generation, created_at. Unique on (issuer, subject); index on (email).
  - `app.sessions`: id, account_id fk, generation, token_hash bytea unique, device_label, shared bool, expires_at, revoked_at, created_at. Indexes on (account_id, revoked_at) and (expires_at).
  - `app.recovery_requests`: id, account_id fk, state check (open, proof_needed, approved, rejected, expired), reason_code, requested_at, decided_by, expires_at. Indexes on (account_id, state) and (state, expires_at).
  - `app.auth_transactions`: id, client_id, return_route, state_hash, nonce_hash, code_challenge, idem_key, consumed_at, expires_at, account_id.
  - All four have forced RLS.
  - Security-definer functions with fixed `search_path`:
    - `app.session_actor(token_hash)` returns (account_id, generation) or nothing. The API resolves the actor before RLS context exists.
    - `app.consume_auth_tx`, `app.upsert_account` (insert on conflict (issuer, subject) do nothing), `app.open_session`.
  - Revoke goes through the D-144 epoch function.
- **Context:** `try.actor_id` = account id and `try.session_epoch` = the session generation. They come from the validated session (V-33 ends here). The probe `x-probe-actor` header stays for `/_probe` only.
- **API module** `apps/api/src/auth.ts`:
  - `POST /api/v1/auth/start` (Idempotency-Key) and `POST /api/v1/auth/callback` (code + state + code_verifier; checked against the issuer double);
  - `POST /api/v1/me/sessions/revoke` (Bearer) and `POST /api/v1/recovery-requests`;
  - plus `GET /api/v1/me` and `GET /api/v1/recovery-requests/{id}` for status.
  - Refusal codes: CLIENT_NOT_REGISTERED, STATE_CONSUMED, TOKEN_INVALID, SESSION_EXPIRED, ISSUER_UNAVAILABLE, REQUEST_OPEN, RATE_LIMITED.
- **Issuer double (D-149):** `apps/issuer/src/main.ts`, a small Node HTTP server started by the shim like the API and worker.
  - Routes: authorize (auto-consents a synthetic user chosen by `login_hint`), token (PKCE S256 check, one-time code), JWKS (HS256 shared test secret) and discovery.
  - It refuses to start if `NODE_ENV=production` or `TRY_ENV=production`.
- **Outbox events:** account.created, session.revoked, recovery.opened.
- **App:**
  - `mobile/app/sign-in.tsx`: Continue with provider → the issuer double page → `/auth/callback` route → session saved with expo-secure-store.
  - Settings gains "Sign out all devices" and "Using a shared phone?".
  - `mobile/app/recovery.tsx`: Find my work plus status.
  - Exact p060 words in en and hi. Real sessions replace the P006 fixture accounts; the partition and clear rules are kept.
- **Tests:** the nine verbatim tests go in `apps/api/test/auth.test.ts` and `db/test/accounts.test.mjs`; the adversarial cases in pocket O; e2e in `scripts/test/e2e/mobile.e2e.mjs` (JRN-1601..1610).

## Progress
- [x] A restatement
- [ ] B build-or-adopt record
- [ ] C change plan
- [x] D contracts
- [x] E/F migration
- [x] G row security
- [x] H–N the nine tests
- [x] O adversarial cases
- [x] P outbox consumers + Q recovery history (0006)
- [ ] R–W the app
- [ ] X meters
- [ ] Y tester
- [ ] Z close
