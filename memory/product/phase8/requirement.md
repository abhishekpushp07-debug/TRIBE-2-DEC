# Tribe 8 — Accounts and sessions I

- **Phase version:** phase-8
- **Overall goal:** Students create one Tribe account and stay safely signed in. There are two sign-in methods:
  - **Email one-time code:** our own account system, with JWT-free opaque sessions.
  - **Continue with Google:** Emergent-managed Google sign-in.
- Both bind to **one** account. Sessions rotate safely. Signing out of a device ends it everywhere at once.
- **Pocket cards:** `plan/tribe/pockets/tribe-008.md` (CS-001–003).
- **Decisions:** D-02 (both methods), D-03 (18+ only), D-15 (managed email), golden rule 8 (canonical form).
- **Source:** AR p.51 (sessions), PB p.10.

**Pockets, in order, one commit each:**
- **P0** · Close the public integrations status route (CLI only until operator accounts exist)
- **P1** · Account model and identity binding
- **P2** · Email one-time code
- **P3** · Google sign-in
- **P4** · Sessions and refresh rotation (CS-002)
- **P5** · Sign-out and revocation (CS-003)
- **P6** · Mobile sign-in flow

## Functional requirements

### P1 · Account
- REQ-1 [always] The system shall give each account one canonical opaque ID of the form `acc_` + ULID. The ID never changes.
- REQ-2 [always] The system shall store each identity as a unique pair (provider, subject): `email_otp` uses the canonical email, `google` uses the Google subject. The email is canonicalized once on write: trimmed, Unicode NFC, lowercase.
- REQ-3 [event] When an identity with a verified email matching an existing account's verified email signs in, the system shall link it to that account. No second account is created.
- REQ-4 [unwanted] If two devices submit the same sign-in completion at the same time (CS-001 race), then the system shall create exactly one account, and both requests get valid sessions for it.
- REQ-5 [event] When a new account is created, the system shall require the person to confirm "I am 18 or older" and record `age_state = AGE_DECLARED`. No birthdate is stored.
- REQ-6 [unwanted] If the person does not confirm they are 18 or older, then the system shall not create the account. It shows "Tribe is for students aged 18 and over" with no further action.

### P2 · Email one-time code
- REQ-7 [event] When a person requests a code for an email, the system shall send a 6-digit code through the Emergent-managed email service. The code is valid for 10 minutes. Only an HMAC digest of the code is stored.
- REQ-8 [unwanted] If more than 5 wrong codes are entered, or more than 5 codes are requested per email per hour, or more than 20 per network address per hour, then the system shall refuse further attempts with a neutral message and a retry time.
- REQ-9 [always] The system shall give the same response whether or not an account exists for the email, so it never reveals who has an account.
- REQ-10 [unwanted] If the email service is unavailable, then the system shall say "We couldn't send the code. Try again in a minute." It never shows or logs the code.

### P3 · Google sign-in
- REQ-11 [event] When a person taps "Continue with Google", the system shall complete the Emergent-managed Google flow. It exchanges the returned session for the Google identity on the server only, then binds or creates the account (REQ-2–6).
- REQ-12 [unwanted] If the Google flow is cancelled or fails, then the system shall return to the sign-in screen with "Google sign-in didn't finish. Try again." No account or session is created.

### P4 · Sessions
- REQ-13 [event] When sign-in completes, the system shall issue an opaque access token (15 minutes) and an opaque refresh token (30 days idle), both random 256-bit values. Only their digests are stored, in a session family tied to the device.
- REQ-14 [event] When a valid refresh token is used, the system shall issue a new access and refresh pair, and mark the old refresh token used.
- REQ-15 [unwanted] If an already-used refresh token is presented within 10 seconds by the same session (CS-002 race, lost response), then the system shall return the same replacement pair again instead of failing.
- REQ-16 [unwanted] If an already-used refresh token is presented after that grace window, then the system shall revoke the whole session family and require sign-in again.
- REQ-17 [always] The system shall keep tokens in secure device storage on native apps. On web it keeps them in an HTTP-only, Secure, SameSite=Lax cookie with a CSRF check on every state-changing request.
- REQ-18 [always] The system shall provide one canonical actor-context dependency for all later routes. It holds the account ID, session ID, age state and policy epoch. Unauthenticated requests get an anonymous actor.

### P5 · Revocation
- REQ-19 [event] When a person signs out on a device, the system shall revoke that session and bump the account's policy epoch. Within 5 seconds every request or realtime connection still using that session is refused or closed.
- REQ-20 [unwanted] If a realtime reconnect races a sign-out (CS-003 race), then the system shall refuse the reconnect, because authorization is checked against the current epoch, not a cached decision.
- REQ-21 [always] The system shall never write tokens, codes, cookies or full emails to logs. Emails in logs are masked to their first letter and domain.

### P6 · Mobile
- REQ-22 [event] When a signed-out person opens the app, the system shall show a Welcome screen with the Tribe wordmark, "Continue with Google", and "Continue with email".
- REQ-23 [event] When the email path is chosen, the system shall show email entry, then a 6-digit code entry (paste and autofill supported), then the 18+ confirmation for new accounts, then the Home tab.
- REQ-24 [event] When a signed-in person opens Profile, the system shall show their masked email and a "Sign out" action that returns to Welcome.
- REQ-25 [always] The system shall keep the five-tab shell, flags and design tokens unchanged, and use English + Hindi strings from the canonical table for every new label.
- REQ-26 [always] The system shall change only:
  - `backend/modules/identity/`
  - `backend/modules/integrations/` (P0, and provider status → active)
  - `backend/modules/platform_flags/registry.py` (new keys)
  - `backend/tests/`
  - one `include_router` line in `server.py`
  - `mobile/src/features/auth/`
  - `mobile/src/i18n/` (new keys)
  - the mobile app routes needed for Welcome and Profile sign-out
  - `docs/`

### C · Post-deploy carry-overs (found in the T8-C1 production check, 2026-12-03)
Each is its own pocket with its own frozen boundary, built before P6.
- REQ-27 [unwanted] If the backend is not positively identified as preview, then the system shall not load `backend/flags_signing.preview.env`. Production serves `signed: false` until `prod-1` exists (decision 0007). Production mobile builds shall not trust `preview-1`.
  - Evidence: production `/api/v1/flags` returned `kid: preview-1`, because the deploy copies gitignored files.
  - Boundary: `backend/modules/platform_flags/`, `mobile/src/flags/`, `backend/tests/`, `docs/`.
- REQ-28 [always] `/api/v1/release` shall expose a digest of the full route table, hidden routes included, without exposing the schema. Production close-out shall prove drift from that digest when `/api/openapi.json` is unavailable.
  - Evidence: production answers 404 to `/api/openapi.json` (the platform edge; there is no code condition), so the T8-C1 close-out stayed Pending.
  - Boundary: `backend/modules/platform_release/`, `backend/tests/`, `docs/`.
- REQ-29 [always] CORS shall allow credentials only for a canonical allowlist of origins: preview, `https://billpe.ai`, `https://www.billpe.ai` and `https://tribe-campus.emergent.host`, held in one config place. It shall never allow `*` with credentials.
  - Boundary: the CORS block in `server.py`, one config module, `backend/tests/`, `docs/`.
- REQ-30 [always] Backend tests shall reuse one database per test worker and close their connection pools. Peak open files on the shared mongod shall stay under 60% of its limit across 5 full runs.
  - Boundary: `backend/tests/`, test helpers inside `backend/modules/*/tests/`.

## Quality requirements
```
Q-1  Tag: Safety.Isolation
     Scale: count of changed files outside REQ-26
     Meter: git diff --name-only against the Tribe 7 final commit
     Must: 0
     Plan: 0
Q-2  Tag: Correctness.OneAccount
     Scale: accounts created per identity under 50 concurrent identical completions, 20 rounds
     Meter: race test
     Must: 1
     Plan: 1
Q-3  Tag: Security.Revocation
     Scale: seconds from sign-out until the revoked session's requests and sockets are refused
     Meter: 5 timed runs
     Must: 5 s
     Plan: 1 s
Q-4  Tag: Privacy.Logs
     Scale: count of tokens, codes, cookies or unmasked emails in logs and evidence
     Meter: hygiene scan after all tests
     Must: 0
     Plan: 0
Q-5  Tag: Speed.SignIn
     Scale: p95 ms for code verify → session issued, server side
     Meter: 200 synthetic runs
     Must: 300 ms (estimate)
     Plan: 80 ms (estimate)
```
