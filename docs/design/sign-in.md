# Sign-in design: a mobile number and a PIN the user sets, forgot PIN, codes by SMS

D-196 (this design's register entry) records this design (9 Dec 2026) and supersedes D-185. The repository was read at 5f2fd50; line numbers are at that commit. This design is the input to P007-A.A's restatement (spec.md, D-191) and to P001-A.Q's measurements.

## 0. Scope, sources and labels
- The owner's words (order of truth 1, CLAUDE.md:16-17), verbatim (OWNER-ACTIONS.md:69): "Login bas mobile number pin banao forget pin. Otp launch se phle lagayenge pipeline bna lena".
  - People see a mobile number, a PIN they set, and "Forgot PIN?".
  - There is no Google, no password and no email, and nothing else the owner did not ask for.
- Words kept from the books (CP p60): "Sign in or sign up"; "Find my work"; "Using a shared phone? You will be signed out when you close the app."; "Sign out all devices"; "Every other device is signed out. Your drafts and classes are safe."; "This sign in took too long. Please start again."
- The 18+ decision stays in A03: "A missing value must never default to adult." (CE p65; P009.md:30).
- Books: CP = docs/books/claude/TRY_01_Product_V3.pdf; CE = docs/books/claude/TRY_02_Engineering_V3.pdf; GM = docs/books/gpt/TRY_01_Mission_Focused_V3.pdf; GE = docs/books/gpt/TRY_02_Engineering_Focused_V3.pdf. Phase files are memory/product/TRIBE-BUILD-GUIDE/phases/Pnnn.md; GUIDE.md is memory/product/TRIBE-BUILD-GUIDE/GUIDE.md.
- Standards: NIST SP 800-63B-4 (nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-63B-4.pdf) and OWASP ASVS 5.0.0 at Level 2. The level is [inferred] from ASVS 6.6.1: "For L3 applications, phone and SMS must not be available as options."
  - Where the owner's form departs from either standard, the conflict row "NIST, ASVS and GE p157 vs the owner's form" (plan/conflicts.md) records the departure and its compensations.
- Labels:
  - [measured]: one run on 9 Dec 2026 (Node v24.22.3, 4 CPUs), not yet in the repository; P001-A.Q and P007-A.PIN re-run it and commit it.
  - [documented]: the cited page, read 8-9 Dec 2026.
  - [inferred]: reasoned from measured or documented facts.
  - [guessed]: a starting value that the pilot measures.
- Three reviews shaped this design: security (19 findings), compliance (11) and simplicity (14). Section 12 lists what they changed, cut and refused.

## 1. Terms
- **Device secret:** 32 random bytes the app makes on first run, encrypted under an AndroidKeyStore key (P006-A.1H). Requests send it as `device`; the server keeps only its SHA-256, device_hash.
- **Bound phone:** a phone that has a personal sessions row for the account. The binding outlives sign-out; "Sign out all devices" removes it.
- **Code:** the 6-digit SMS code.
- **Challenge:** the otp_challenges row a code belongs to. Once verified, the challenge is the proof for the next step; there is no separate ticket.

## 2. Flows

### 2.1 Number screen ("Sign in or sign up", CP p60)
- The country code opens on +91; only country codes that have an SMS route are accepted, from one constant list in the API (D-183, :209): +91 alone at launch (D-198).
- Above the field: "This pilot is for people aged 18 or older." (CP p65). CP p57 asks for this: "Explain the age requirement before collecting details."
- Under the field, a short notice block in Hindi and English, with a link to the full notice. It says what is collected, why, for how long, and that an SMS supplier sends the codes. DPDP Rules 2025 r.3(a): the notice must "be presented and be understandable independently of any other information". Counsel writes the words (OA-06; section 16).
- Visible without scrolling: "Using a shared phone?", "Find my work" and "Get help for someone under 18" (P056.md:194).
- A number bound on this phone goes straight to Enter PIN and sign-in {kind:'bound'}, with no SMS (the app keeps the list of numbers bound on the phone). If the server answers 401 CODE_NEEDED (the binding is gone), the app takes the code path.
- Every other number takes the code path: POST /v1/auth/start, then the Code screen. The shared choice applies only to the code path.

### 2.2 Code screen
- The field carries AUTOFILL_HINT_SMS_OTP. Android's reference: "Hint indicating that this view can be autofilled with a SMS One Time Password (OTP)." (developer.android.com/reference/androidx/autofill/HintConstants). A typed or pasted code is always accepted.
- "Resend code" after 60 s [guessed], and "Change number".
- POST /v1/auth/verify answers {kind:'new'} or {kind:'existing'}. Only after the code does the holder of the number learn whether it has an account (GE p158).

### 2.3 Sign-up (verify said 'new')
- A03's 18+ step binds its decision to this verified challenge, which is the "provisional application" of CE p66. Any answer except 'eligible' ends with A03's exit, and no account row is written. CP p64: "The proposed adult pilot stops account creation".
- Until P009 builds A03, production's age function answers {kind:'missing'}, so nobody is eligible. Tests use A03's test adapter. GE p942: "Use test adapters for identity and age checks."
- The person creates the PIN twice, then the app calls POST /v1/auth/sign-up. One transaction writes the account; the sessions row (bound unless shared); the challenge, marked used; and the audit rows account.created and session.created. The answer is 201 with the token.
- The Create PIN screen says once: "Codes come by SMS. Anyone who takes over your SIM could get them, so keep your PIN secret. Tribe never asks for your PIN or code."
  - ASVS 6.6.1 asks that "the service provides information on their security risks to users".
  - GM p157: support "will never ask for passwords, one-time codes or a payment to restore access".

### 2.4 An existing number on a phone that is not bound (verify said 'existing')
- Enter PIN, then sign-in {kind:'code'}. A wrong PIN may be retried while the challenge lives; each wrong PIN counts in the account's code-path counter.
- Success binds the phone (unless shared) and queues the new_phone SMS.
- "Forgot PIN?" on this screen opens Find my work (reason forgot_pin). A code alone never resets a PIN.
- "This number is new to me" opens Find my work (reason number_reissued). CP p58: "A new owner of an old phone number should gain no automatic right to the previous profile."

### 2.5 Forgot PIN on a bound phone
- "Forgot PIN?" on Enter PIN calls /start. The server sees that this phone is bound to the number's account and gives the challenge the purpose pin_reset, counted in its own bucket (number, phone).
- Then: the code, the new PIN twice, and POST /v1/auth/pin-reset. The answer is 204, with no token (OWASP Forgot Password Cheat Sheet: "Don't automatically log the user in"). The app then signs in with {kind:'bound'} and the new PIN.
- The bound phone and the code are the other authenticators, so this binds a new PIN rather than recovering the account. NIST §4.2: "Replacement of a forgotten password where the subscriber can authenticate with one or more other authenticators is considered to be the binding of a new authenticator". It bypasses no factor (ASVS 6.4.3).

### 2.6 Change PIN (Settings)
- The current PIN, then the new PIN twice, then POST /v1/me/pin. ASVS 6.2.3: "password change functionality requires the user's current and new password".

### 2.7 Every PIN write (change or reset), in one transaction
- The new hash is stored, and every counter of the account goes back to 0.
- The epoch moves, and only the current session (if any) takes the new generation, so every other session ends (D-182). This is stricter than ASVS 7.4.3, which asks only for "the option to terminate all other active sessions". Other phones stay bound and need the new PIN.
- Every other live challenge for the number ends (expires_at = now). OWASP Forgot Password Cheat Sheet: "invalidate existing sessions and outstanding password reset and recovery links or codes".
- The pin_changed SMS is queued, and the audit row pin.changed or pin.reset is written.

### 2.8 Sign out
- POST /v1/auth/sign-out: a personal row keeps its binding and loses its token; a shared row is deleted.
- The app clears "pending uploads, drafts, cached private data, signed links and push tokens" (CLAUDE.md:325; P006-A.1M).
- "Sign out all devices" asks for the PIN, then calls POST /v1/me/sessions/revoke. ASVS 7.5.2: "(having authenticated again with at least one factor) terminate any or all currently active sessions".
  - The epoch moves; the current session keeps working.
  - The account's other sessions rows are deleted, so the other phones are signed out, unbound, and need a code next time. CP p59: "Signing out of all sessions must end access from the original phone."
  - The screen then shows CP p60's words.

### 2.9 Shared phone ("Using a shared phone?")
- Always a code, then the PIN. The phone is never bound.
- The token lives in memory only, never in saved state. After more than 1 minute in the background [guessed], seen through ProcessLifecycleOwner, the app drops the token and sends sign-out if it can. Reopening then shows the sign-in screen (founder check 3, P007.md:65).
- The server lifetime is 12 hours.

### 2.10 Find my work
- Reasons: forgot_pin, number_reissued and lost_number. No code is needed, because the person may have lost the number.
- POST /v1/recovery-requests answers the same 202 {requestId, state:'proof_needed'} for every number, never 409. A repeat from the same phone returns its open request; that is how the app shows "Request status" (CP p60).
- It changes nothing on the account: anyone can file one, so it holds nothing.
- Staff decide in P081, which comes before launch. P081.md:28: "Regain access through a staff-checked recovery with a fresh sign-in."

## 3. The code pipeline and its switch

### /start
- POST /v1/auth/start checks the per-IP limit (P002-A.N), then runs one transaction under pg_advisory_xact_lock on a hash of the number:
  - The purpose is derived, never sent: a phone bound to the number's account gets pin_reset; any other phone gets number. Each purpose is accepted only by its own endpoints: number by sign-up and sign-in, pin_reset by pin-reset.
  - The bucket's limits (section 6) are counted from its challenge rows. The bucket is the number, or (number, phone) for pin_reset.
  - A repeat from the same phone within 60 s returns the live challenge and sends nothing.
  - Otherwise it writes the challenge, the outbox row and the audit row code.sent, and answers 202 {challengeId, resendAfterS}. The answer is the same for every number.

### The code
- code = HMAC-SHA-256(K_otp, challengeId || salt): the first 8 bytes as an unsigned integer, mod 10^6, zero-padded to 6 digits. K_otp = HKDF-SHA-256(AUTH_PEPPER, "otp").
- The salt is 16 bytes from crypto.randomBytes. It is kept on the row and never returned.
- Nothing secret is stored: the database alone gives no code, and neither does the pepper alone; the outbox row holds only the challenge id.
- NIST §3.1.3.2 asks for codes "at least six decimal digits (or equivalent) in length using an approved random bit generator". Conformance is [inferred]: the randomness is the salt, from Node's CSPRNG. ASVS 6.5.3 and 6.5.4.

### /verify, under the same lock
- The challenge must be 'sent', unexpired and from the same phone. Otherwise the answer is 410 CODE_EXPIRED, and the app shows "This sign in took too long. Please start again." (CP p60).
- 10 wrong codes in 24 hours in the bucket give 429. NIST §3.1.3.2: "Generating a new authentication secret SHALL NOT reset the failed authentication count."
- The compare is constant-time (crypto.timingSafeEqual). A wrong code adds 1 to the challenge's tries: 400 CODE_WRONG. A match sets 'verified', with a fresh 10-minute expiry.
- A second verify gets 410. NIST §3.1.3.2: "Verifiers SHALL accept a given authentication secret as valid only once during the validity period"; ASVS 6.5.1.

### Sending
- The outbox loop runs inside the API and is woken right after the commit (D-181). It re-reads each row before acting (CLAUDE.md:316): a code goes out only while its challenge is still 'sent' and unexpired.
- It calls send({to, lang, message}) in the identity file (D-186). CLAUDE.md:249: "One adapter is one file named by capability".
  - message: {kind:'code', code} | {kind:'new_phone'} | {kind:'pin_changed'}.
  - result: {kind:'accepted', ref} | {kind:'refused', reason} | {kind:'retry', afterS}.
  - lang (hi or en) comes from the request's Accept-Language and is stored on the outbox row.
- The SMS is the first remote supplier call. D-181: "The outbox engine, its table and its policies arrive with the first remote call, and its 13 tests are ported first."
- No supplier call happens inside a request (D-194).

### Two senders, one interface
- The test sender exists only in the test module. D-183: "Tests build their own module. Production has no probe route, header or switch." It keeps messages in memory for assertions and never opens a socket.
- The real sender is the chosen supplier's; P100-A.SMS writes it after OA-09. No paid supplier is needed to build or test anything now.

### The switch fails closed
- The production entry point builds only the real sender. It logs config_missing, with key names only, and exits 78 (the first build's pattern, packages/policy/src/config.ts:54-55) when:
  - SMS_API_KEY or AUTH_PEPPER is missing;
  - only one of REVIEW_PHONE and REVIEW_CODE is set; or
  - the real sender is not written yet.
- No flag turns codes off or skips them. The first build instead turned sign-in off with a 503 when its keys were empty (config.ts:27).
- Lint refuses src/ importing the test module. A test asserts each exit.

### Play review login (P100-A.SMS; the conflict row "Play's sign-in details for review vs D-183")
- For REVIEW_PHONE only: /start queues no SMS, so the send caps do not apply; verify compares against REVIEW_CODE in constant time.
- The PIN is still needed. The wrong-code cap, the per-IP limits and the PIN locks apply as for any number.
- Every use writes review.login. No route, header or flag is added.

### Abuse signal
- Once an hour, if codes sent minus codes verified in the last hour exceed 200 [guessed], the loop writes one otp.burst audit row. CE p59: "Alert on ... suspicious resend bursts". CP p59: "Review spikes in repeated sends, failed proof attempts".
- The row is shown on the staff pages (D-188). The supplier's low-balance alert is the owner's money signal.

### Templates (drafts for DLT; the owner registers them in OA-09, section 14)
- Category Service, header suffix -S. TRAI's Third Amendment 2026 (05 of 2026, trai.gov.in/sites/default/files/2026-09/Regulation_18092026.pdf) makes "OTPs for authentication, such as app login, password reset, two-factor authentication etc." Service messages.
- The code variable is #numeric#: "Numeric values. Must be digits only" (TRAI Directions of 18 Nov 2025, Annexure-I).
- No link and no phone number. CP p57: "Explain what to do if the recipient did not request it."
- The six templates [all measured]:

| Template | Text | Length | Fixed text |
|---|---|---|---|
| code_en | "{#numeric#} is your Tribe code to sign in or reset your PIN. It expires in 10 minutes. Never share it; Tribe never asks for it. Not you? Ignore this." | 144 GSM-7 characters with the code | 96 % |
| code_hi | "{#numeric#} Tribe लॉगिन/PIN कोड, 10 मिनट। न बताएं। नहीं मांगा? छोड़ें" | 64 UCS-2 units | 91 % |
| new_phone_en | "Tribe: your account was signed in on a new phone. Not you? In Tribe, tap Sign out all devices or Find my work." | 110 characters | 100 % |
| new_phone_hi | "Tribe: नए फ़ोन पर लॉगिन हुआ। आप नहीं? Tribe में Find my work चुनें" | 66 units | 100 % |
| pin_changed_en | "Tribe: your PIN was changed. Not you? In Tribe, choose Find my work." | 68 characters | 100 % |
| pin_changed_hi | "Tribe: आपका PIN बदला गया। आप नहीं? Tribe में Find my work चुनें" | 63 units | 100 % |

- Each template is one SMS [inferred: one SMS holds 160 GSM-7 characters or 70 UCS-2 units].
- TRAI's 30 % fixed-content rule applies only to a template with "more than three variables" (Regulation of 12 Feb 2025, 4(3)(j)). Ours have at most one.

## 4. Data
One migration. Row security is on and forced for every table (CLAUDE.md:312-313).

### accounts (CE p60's table, changed)
- id.
- phone: text, not null, unique; E.164 ('+', the country code, then the number, at most 15 digits), checked; the accepted country codes are one constant list in the API (D-183, :209): '+91' and 10 digits alone at launch (D-198).
- pin_hash: text, not null. A PHC string: $argon2id$v=19$m=19456,t=2,p=1$salt$hash.
  - AUTH_PEPPER enters as Argon2's secret input, through HKDF with the label "pin". Node's documentation: the secret is "known as pepper in password hashing applications".
  - app_user has no grant on this column.
- pin_failures: smallint 0-5, the code-path counter.
- created_at.
- Removed: issuer, subject, email, session_generation (D-182) and status. P081 adds a status column with its first user.

### sessions (CE p60's table, changed)
- One row per account and phone, holding the binding and an optional token.
- id; account_id; device_hash (bytea); kind 'personal' | 'shared'.
- token_hash: bytea, unique, null when signed out. expires_at is null exactly when token_hash is null.
- pin_failures: smallint 0-5, this phone's counter.
- generation (the D-182 epoch); created_at.
- Constraints: unique (account_id, device_hash); index (device_hash); check (kind = 'personal' or token_hash is not null).
- No device_label column; P018 adds it with the devices list.
- Each signed-in request reads its row by token_hash through session_actor: one index read (D-194).

### otp_challenges (new)
- id (uuid); phone; device_hash; purpose 'number' | 'pin_reset'; salt (bytea, 16 bytes); state 'sent' | 'verified' | 'used'; tries (smallint); expires_at; created_at.
- Indexes: (phone, created_at) and (expires_at).
- app_user has no grant; only SECURITY DEFINER functions touch the table.
- The API's loop deletes rows 24 hours after they expire, as it already sweeps expired idempotency keys (D-181). The same loop deletes shared sessions rows past their expiry. The audit row code.sent keeps the record.

### recovery_requests (CE p60's table)
- CE p60's columns: id, account_id, state in (open, proof_needed, approved, rejected, expired), reason_code, requested_at, decided_by, expires_at. Its indexes: (account_id, state) and (state, expires_at).
- Changes:
  - account_id is nullable: null when the number has no account;
  - phone (staff-only) and device_hash are added;
  - reason_code in ('forgot_pin', 'number_reissued', 'lost_number');
  - expires_at is 14 days after the request [guessed];
  - a partial unique index on (phone, device_hash) while 'open' or 'proof_needed'.
- P007 writes only 'proof_needed'. Staff decide in P081.

### Kept
- app.session_epochs and epoch_ok() (D-182).

### Audit rows (audit_log)
- Written in the command's own transaction (D-181).
- Nine events: account.created, session.created, code.sent, pin.changed, pin.reset, session.revoked, recovery.opened, otp.burst, review.login. P007.md:40 names three of them.
- Each keeps the full number, the IP and the device hash in staff-only columns, read only through a SECURITY DEFINER function behind a staff case.
- They are kept 1 year from each event (DPDP Rules 2025 r.6(1)(e): "for a period of one year"; r.8(3)), and at least 180 days after the account is deleted (IT Rules 2021 r.3(1)(h)). Their deletion starts only after the owner approves (OA-06; CLAUDE.md:388).

### Config
- Four new SECRET keys: AUTH_PEPPER (32 random bytes [inferred]), SMS_API_KEY, REVIEW_PHONE and REVIEW_CODE.
- AUTH_SECRET and the five issuer keys of the first build (config.ts:28-33) are not carried over.
- Every limit, every template id and the header are constants in code (D-183).

## 5. Endpoints (9)
- Bodies with variants are oneOf with a discriminator (CLAUDE.md:122).
- Errors follow RFC 9457 with exact codes (P007.md:85), and never echo a submitted value.

1. POST /v1/auth/start (public) {phone, device} → 202 {challengeId, resendAfterS}.
   - Errors: 400 PHONE_INVALID; 429 RATE_LIMITED {retryAfterS}.
2. POST /v1/auth/verify (public) {challengeId, code, device} → 200 {kind:'new'} | {kind:'existing'}.
   - Errors: 400 CODE_WRONG; 410 CODE_EXPIRED; 429 RATE_LIMITED.
3. POST /v1/auth/sign-up (public; needs a verified 'number' challenge) {challengeId, device, pin, shared} → 201 {token, expiresAt}.
   - Errors: 410 CODE_EXPIRED; 403 AGE_NOT_ELIGIBLE; 400 PIN_TOO_EASY {reason: 'common' | 'own_number'}; 409 ACCOUNT_EXISTS; 429 RATE_LIMITED.
4. POST /v1/auth/sign-in (public), oneOf {kind:'bound', phone, device, pin} | {kind:'code', challengeId, device, pin, shared} → 200 {token, expiresAt}.
   - The code kind has no phone field: the number comes from the challenge.
   - Errors: 401 CODE_NEEDED (the bound kind, when this phone holds no personal binding to that number; the answer is the same for every number, and the lookup starts from device_hash); 401 PIN_WRONG {triesLeft}; 423 PIN_LOCKED; 410 CODE_EXPIRED; 429 RATE_LIMITED.
5. POST /v1/auth/pin-reset (public; needs a verified 'pin_reset' challenge from a phone that is still bound) {challengeId, device, newPin} → 204.
   - Errors: 410 CODE_EXPIRED; 400 PIN_TOO_EASY; 429 RATE_LIMITED.
6. POST /v1/auth/sign-out (session) → 204.
7. POST /v1/me/pin (session) {currentPin, newPin}, through runCommand with an Idempotency-Key (D-182) → 204.
   - Errors: 401 PIN_WRONG {triesLeft}; 423 PIN_LOCKED; 400 PIN_TOO_EASY; 429 RATE_LIMITED.
8. POST /v1/me/sessions/revoke (session) {pin}, with an Idempotency-Key → 204.
   - Errors: 401 PIN_WRONG {triesLeft}; 423 PIN_LOCKED; 401 SESSION_EXPIRED; 429 RATE_LIMITED.
9. POST /v1/recovery-requests (public) {phone, device, reason} → 202 {requestId, state:'proof_needed'}, never 409.
   - Errors: 400 PHONE_INVALID; 429 RATE_LIMITED.

### Replays
- Sign-up or sign-in may be sent again with its used challenge, from the same phone, before the challenge expires. It gets a fresh token for the same sessions row, after the PIN is checked again. This works only while that row's token is live and epoch_ok() passes; otherwise the answer is 401 SESSION_EXPIRED.
- A row is never recreated. CE p862: "Refresh cannot recreate a session after its revocation wins." GE p158: "A reused grant cannot create another session or reapply changes."
- pin-reset sent again returns 204 and changes nothing.
- Tokens are crypto.randomBytes(32), stored as SHA-256 (ASVS 7.2.3). Nothing secret is kept for replay. P004.md:24: "No long-lived secret stored as a replay response".
- This amends D-182's "Sign-in replays by its consumed nonce". The first build derived its tokens from AUTH_SECRET instead (apps/api/src/auth.ts:23-24).

## 6. Limits and numbers

### PIN
- Length: 6 digits [inferred]: the owner said "pin", NIST's floor for codes is six digits, and 6 digits make an offline search 100 times longer than 4.
- The PIN study (arxiv.org/abs/2003.04868): against a throttled attacker, "using 6-digit PINs instead of 4-digit PINs provides little to no increase in security". So the throttles and the binding carry the protection.
- Refused PINs: the 3,000 most common six-digit entries of the NCSC list in SecLists (MIT licence; 11,076 six-digit entries [measured]), and any 6 consecutive digits of the person's own number. The screen says which rule refused the PIN (the PIN_TOO_EASY reason).
- Sources: ASVS 6.2.4 asks that PINs are "checked against an available set of, at least, the top 3000 passwords which match the application's password policy". ASVS 6.1.2 and 6.2.11 cover context-specific words.
- P007-A.PIN records the list's source, licence and commit (D1, CLAUDE.md:61-63). If the list fails D1, 6.2.4 is recorded as a deviation.

### Locks
- 5 wrong PINs in a row lock that path [guessed]. NIST §3.2.2 allows "no more than 100".
- The paths: the code path (accounts.pin_failures) and each bound phone (sessions.pin_failures).
- Each try is counted before the compare (UPDATE ... RETURNING), so parallel guesses cannot pass the limit.
- A success clears only its own counter. A PIN write clears all of them.
- A stranger cannot lock someone else's bound phone. ASVS 6.1.1: controls must "prevent malicious account lockout".
- Unlocking: a locked bound phone unlocks through forgot PIN (2.5); a locked code path unlocks through a PIN write from a bound phone or a signed-in session, or through staff (P081).

### Hashing
- Argon2id with m=19456 KiB, t=2, p=1. OWASP Password Storage Cheat Sheet: "Use Argon2id with a minimum configuration of 19 MiB of memory, an iteration count of 2, and 1 degree of parallelism."
- A random 16-byte salt per hash. Node: "It is recommended that a nonce is random and at least 16 bytes long."
- Hashing runs through the async crypto.argon2, which was "Added in: v24.7.0" (nodejs.org/api/crypto.html). The API's engines field therefore needs ">=24.7 <25"; package.json:15 has ">=24 <25".
- Cost: 23.37 and 38.69 ms median per hash, in two runs of 40 [measured].
- At most 2 hashes in flight per API instance. A third request gets 429 with Retry-After, and the app retries once.
  - With 64 hashes queued and no cap, an unrelated dns.lookup took 580.4 ms median (idle: under 6 ms) [measured].
  - With a cap of 2: 0.21 ms, at 62.7 hashes a second [measured].
  - With a cap of 4: 10.27 ms, at 107.6 hashes a second [measured].
- P001-A.Q (D-195) re-measures this on the API's instance size if known, 10 runs each: Argon2id at these parameters with a 32-byte secret on Node 24.7 or later, in ms per hash; PIN checks a second with at most 2 hashes in flight; and the delay of other thread-pool work (dns.lookup) with no cap and with the cap. scrypt stays in its comparison.
- 10 PIN checks a minute per account and 100 an hour per IP [guessed], through the rate-limit primitive (P002-A.N).
- Nothing hashes before a bound phone's row, a verified challenge or a session exists, so a stranger cannot make the API hash [inferred].
- Offline, the hashes cannot be searched without the pepper. With the pepper, the whole 6-digit space costs 6.5 to 10.7 hours per account per core [inferred from the measured times].

### Codes
- 6 digits, 10 minutes, accepted once. NIST §3.1.3.2: "the authentication SHALL be considered invalid unless completed within 10 minutes". ASVS 6.5.5.
- Per bucket (the number, or (number, phone) for pin_reset) [guessed]: one code per 60 s; 5 codes a day; 10 wrong codes a day.
- Per IP: 100 codes and recovery requests an hour [guessed]. IPv6 is counted per /64. The IP comes from do-connecting-ip (D-183). CGNAT can put many people behind one address, so the pilot measures this limit.
- Only country codes that have an SMS route, from one constant list in the API (D-183, :209): +91 alone at launch [inferred: every SMS stays on the DLT domestic route] (D-198).
- No global ceiling. Prepaid supplier credit with no automatic top-up is the spending cap. OWASP API4:2023: "Configure spending limits for all service providers/API integrations. When setting spending limits is not possible, billing alerts should be configured instead."

### Sessions
- 256-bit tokens.
- Lifetimes: 30 days on a personal phone and 12 hours on a shared one (the first build's values, config.ts:34-35). The personal inactivity timeout equals its 30 days. The shared app drops its token after 1 minute in the background.
- Both depart from NIST §2.2.3: at AAL2, the overall timeout "SHOULD be no more than 24 hours" and the inactivity timeout "SHOULD be no more than 1 hour".
  - This paragraph is the documentation ASVS 7.1.1 asks for.
  - The reason [inferred]: the app sits behind the phone's own screen lock, and "Sign out all devices" or a PIN change ends every other session at once.
- Concurrent sessions: one row per account and phone, no cap (ASVS 7.1.2).

### Retention and load
- Challenges are kept until 24 hours after they expire. Audit rows: as in section 4.
- Load (D-194): one index read per signed-in request. Hashing is capped per instance and grows with the number of instances [inferred].

## 7. Protections and their sources
- **No account enumeration:** the same 202 from /start and /recovery-requests for every number; the same 401 CODE_NEEDED, with the lookup starting from device_hash; the same rows written and the same SQL statements run.
  - GE p158: "Return a uniform 202 response across valid and unknown accounts. Control abuse without exposing whether a user exists."
  - OWASP Forgot Password Cheat Sheet: "Ensure that responses return in a consistent amount of time to prevent an attacker enumerating which accounts exist."
- **The PIN never works alone:** it needs a bound phone or a fresh code (ASVS 6.3.3). Without this, 10 guesses on each of 1,000,000 numbers would open about 65,000 accounts [inferred]. That is the study's first-choice rate: in its Table VI, 24 of 369 six-digit PINs fall within 10 guesses.
- **Codes:** a code is tied to one number, one phone and one purpose (ASVS 6.6.2: codes are "bound to the original authentication request"). Tries are counted before the compare, under the number's lock. A code is accepted once.
- **The pepper:** it lives outside the database. OWASP Password Storage Cheat Sheet: "Consider using a pepper to provide additional defense in depth".
- **Notices:** the new_phone and pin_changed SMS. NIST §4.1.2.1: "When an authenticator is added, the CSP SHALL notify the subscriber via a mechanism independent of the transaction binding the new authenticator". The SMS goes to the same number, so it is not fully independent; the gap is recorded in the conflict row "NIST, ASVS and GE p157 vs the owner's form" and in section 11.
- **Re-issued numbers:** a code alone never opens or resets an account. "This number is new to me" goes to staff (CP p58).
- **Money:** a payout-detail change soon after a pin.reset is held. CP p57: "requiring fresh checks before changes to payout details". CE p59: "A financial mutation checks the current generation and recent authentication online." P081 R1 (P081.md:30). P047 (C09) reads the latest pin.reset.
- **Logs:** no PIN, code, device secret or token in logs, and numbers are masked. CE p58: "Redact codes and credentials from all logs." GE p159: "Exclude raw codes, access tokens, identity documents and recovery links from every trace and support export." CLAUDE.md:372.
  - The redaction scanner (P005-A.T) drops the keys pin, newPin, currentPin, code, device and token, and masks runs of 6 digits and phone numbers in E.164 form, whatever the country code (D-198).
  - The identity file logs only {kind, supplier status}. MSG91 takes the code in the request URL: "pass your own value in `otp`" (docs.msg91.com/otp/sendotp.md).
- **Database:** row security is forced. SECURITY DEFINER functions are used only for the steps before a session exists (CLAUDE.md:312-313). Retries return the first result (CLAUDE.md:314).
- **Age:** no default age (CE p65). The first build defaulted to 'adult' (db/migrations/0005_accounts.sql:174).
- **Screens:** screens that show a PIN or a code set FLAG_SECURE. MASWE-0038 (profile L2): "The app removes or masks sensitive data from its views when moved to the background, when being recorded or when a screenshot is taken."
- **No real sends outside production:** CE p41: "No real credentials, no outgoing messages, no paid services." Production fails closed.

## 8. The Android app (Kotlin and Compose, D14)
- **Screens:** Number, Code, Enter PIN, Create PIN, A03's age step, Find my work (request and status), and Settings (Change PIN, Sign out, Sign out all devices).
  - Each screen's states are a sealed interface (CLAUDE.md:119-120).
  - The words are CP p60's, in English and Hindi (P007.md:124).
  - Lucid UI elements: Step Track, Morph, Toast, Focus Ring (P007.md:42).
- **SMS:** the code field carries the autofill hint. The app has no SMS or Call Log permission. Play allows them only for "default SMS handling, default Phone handling, or Assistant handling capability" (support.google.com/googleplay/android-developer/answer/10208820). A manifest lint enforces this (metric 17, CLAUDE.md:183).
- **Storage:** the device secret, the personal token and the list of numbers bound on this phone are encrypted under an AndroidKeyStore key (P006-A.1H). A shared token stays in memory only.
- **FLAG_SECURE:** set on Code, Enter PIN, Create PIN and Change PIN, and on the PIN prompt of "Sign out all devices" (MASWE-0038). CLAUDE.md:270 already sets it on paid screens.
- **Sign-out and switching accounts:** both clear what CLAUDE.md:325 lists (P006-A.1M). Each account on one phone has its own row.
- **Speed:** a tap shows a response within 100 ms (metric 7, CLAUDE.md:173). The PIN is hashed on the server.
- **Demo mode (CLAUDE.md:449):** every sign-in screen runs on sample data, with no server. The demo code is shown on the screen.
- **Not now:**
  - the SMS User Consent API: only if the autofill hint fails on the budget phone (OA-02);
  - the SMS Retriever: its app hash needs the final package name (OA-04);
  - Phone Number Hint;
  - the Digital Credentials API. Play calls it "the recommended option", but no Indian carrier was found: Firebase Phone Number Verification lists "15 regions 21 carriers", none Indian [documented];
  - Play Integrity;
  - push notices (D-188).

## 9. Built now, before launch, at launch
- **Built now** (P007 with P007-A.OTP and P007-A.PIN; nothing waits for the owner): every flow above, driven by tests through the test sender; the outbox, with its ported tests; the limits; the fail-closed start and the lint; the screens and demo mode; the notices, queued and "sent" by the test sender. The owner first sees it in P007's restatement (CLAUDE.md:287) and in demo mode.
- **P007's founder checks** run in demo mode until real SMS exists; their server halves are the tests; the owner repeats them on real phones in P100-A.SMS's real-phone check. Re-aimed:
  - check 2 signs up a different number on phone B;
  - check 5 enters the same code twice, and the second time the screen says the sign-in expired;
  - check 6 is Find my work from phone B, which shows proof needed.
- **Before launch, the owner:** OA-09, real SMS: the business, DLT, the header and six templates, the supplier and two keys (section 14). OA-10, the Play review login (section 15). OA-06's sign-in items: the notice, consent, retention, the deletion page, the Grievance Officer and the CERT-In contact (section 16).
- **Before launch, the builder (P100-A.SMS):** it comes before the launch gate P100-A.J, and is pulled forward as soon as OA-09 is done.
  - The supplier's sender goes in the identity file, with the template ids and the header as constants.
  - A contract test against the supplier's documented API, with no live send in CI.
  - A record of whether the supplier offers a SIM-change signal. NIST §3.1.3.3: "Verifiers SHOULD consider risk indicators (e.g., device swap, SIM change, number porting, other abnormal behavior)".
  - A record of whether the supplier's reports show message text. If they do, only the owner gets dashboard access.
  - The review login.
  - The owner's real-phone check, in which the owner types the code (owner-only, CLAUDE.md:382).
- **Switched on at launch (the first server outside tests):** real SMS codes at three moments (a new number's sign-up; a sign-in on a phone that is not bound; forgot PIN on a bound phone), and the two notices. Nothing else changes. Until then, no server with sign-in can start.

## 10. Tests first (CLAUDE.md:296-303)

### A02's nine tests (P007.md:43-52), re-aimed
1. Two numbers make two accounts. A second sign-up on a number that has an account gets 409 ACCOUNT_EXISTS, and the count stays 1.
2. A used, expired, other-phone, other-purpose or other-number challenge is refused with 410, and no rows are added.
3. Second account on one phone: after A signs out and B signs in, B reads none of A's drafts, even by direct id.
4. /start repeated within 60 s from one phone writes one challenge row and one outbox row.
5. The sign-up response is lost and the phone retries: 201, one account, one session row and a fresh token. The first token no longer works.
6. After revoke {pin} on phone A, phone B's next call gets 401 SESSION_EXPIRED, and B needs a code again.
7. Two phones sign up one number together: one accounts row and one account.created. The other phone gets 409.
8. With the real app role and a forged account id: zero rows of another account's sessions and recovery_requests, and zero rows of otp_challenges.
9. The migration runs up, then down, on a copy with data, and the schema is identical.

### New tests
- Fail closed: the production entry exits 78 without AUTH_PEPPER, without SMS_API_KEY, with only one of REVIEW_PHONE and REVIEW_CODE, and while the real sender is missing; lint refuses src/ importing the test module.
- The test sender opens no socket. The test runs with the network blocked.
- Exact limits under parallel calls:
  - 50 parallel /start calls for one number write one challenge and one outbox row;
  - with timestamps set forward (D-183), a bucket gets at most 5 sends a day;
  - 20 parallel wrong verifies across 2 challenges count exactly 10, then 429.
- A second verify of a verified challenge gets 410. A code computed with a different salt does not verify.
- Two IPv6 addresses in one /64 share a bucket.
- A stranger who spends a number's 5 daily codes does not block the bound phone's forgot PIN.
- Enumeration: /start, /recovery-requests and sign-in {kind:'bound'}, for a number with an account and one without, give the same status and body, write the same rows and run the same SQL statements.
- PIN locks: 10 parallel wrong PINs count exactly 5, then 423; a locked code path does not lock a bound phone, and a bound phone's lock does not lock the code path.
- The common-PIN list and the own-number rule refuse with their reason. The stored hash does not verify without the pepper.
- Hashing limits: 50 parallel correct-PIN sign-ins for one account run at most 10 hashes; a third hash in flight gets 429.
- A PIN write clears every counter, ends every other session and every live challenge, keeps the other bindings, and queues pin_changed.
- Change PIN retried with the same key returns the first 204.
- A phone that is not bound cannot get a pin_reset challenge. pin-reset issues no token.
- A replay after revoke, a PIN reset or sign-out gets 401 SESSION_EXPIRED and creates no row.
- Revoke with a wrong PIN gets 401 and changes nothing.
- Sign-up without an A03 'eligible' decision, including a missing one, gets 403 and writes no account.
- A code sign-in queues new_phone. A shared row never answers sign-in {kind:'bound'}.
- Logs from a full run hold no PIN, code, device secret, token or full number (the scanner, P005-A.T).
- Review login: works only for REVIEW_PHONE with REVIEW_CODE; queues no code SMS; still needs the PIN; writes review.login.
- Find my work answers the same 202 for any number, and a repeat returns the same request.
- Android: in shared mode, press Home, wait 1 minute, reopen, and the sign-in screen shows; FLAG_SECURE is set on each listed screen; the manifest has no SMS or Call Log permission.

## 11. Risks for the owner's restatement (CLAUDE.md:287)
- SMS is a restricted channel. NIST §3.1.3.3: "Use of the PSTN for out-of-band verification is restricted". No stronger method is offered, because the owner asked for the number and PIN only; NIST §3.2.9 ("Offer subscribers at least one alternative authenticator that is not restricted") and ASVS 6.6.1 ask for one.
- The PIN is 6 digits where NIST §3.1.1.2 and ASVS 6.2.1 ask for at least 8 characters, and the number is the only notification and recovery address where NIST §4.6 and §4.2.1.2 ask for two. The conflict row "NIST, ASVS and GE p157 vs the owner's form" records these departures and their compensations.
- A swapped SIM plus a known PIN opens the account on a new phone at once. The only warning channel is SMS, so the new_phone notice then goes to the swapped SIM.
- A thief with the unlocked phone and its SIM can reset the PIN at once and sign the owner out everywhere. The notice goes to that same phone. The owner then uses Find my work from another phone (staff, P081). A wait before such a reset was refused (section 12).
- Without a bound phone, a stranger who sends 5 /start requests a day can deny codes for that number for a day.
- A forgotten PIN without a bound phone waits for staff.
- Whoever learns the review number and code can lock the review account's code path.
- A leaked pepper together with a leaked database allows offline guessing: 6.5 to 10.7 hours per account per core [inferred]. Every PIN must then be reset.
- The per-IP limits may slow real people who share one address (CGNAT).
- 30-day personal sessions exceed NIST's recommendation (section 6).

## 12. What the reviews changed, cut and refused (44 findings)
- **Changed after the security review:** S0, the sign-in body is a oneOf whose code kind has no phone field; S1, one PIN counter per path; S3, one rule for every PIN write; S4, IPv6 counted per /64; S5, a random salt in each code; S6, replays only while the row is live and epoch_ok() passes, and random tokens; S7, hashing caps, including at most 2 hashes in flight; S8, the payout hold keys on pin.reset; S9, PIN keys redacted; S11 (the same as M8), "Sign out all devices" needs the PIN; S12, a forgot-PIN bucket per (number, phone); S13, two SMS notices; S14 in part, the shared token dropped after 1 minute in the background; S15, FLAG_SECURE; S16, the lookup starts from the device; S17, Find my work needs no code and answers a uniform 202; S18, pin-reset gives no token. S2 no longer applies after M0.
- **Changed after the compliance review:** C0, the Play review login; C1, unmasked, staff-only audit columns kept one year, whose deletion waits for the owner; C2, the DLT fee is yearly; C3, a notice block on the Number screen; C4, the SPDI Rules apply until DPDP's rules do; C5, the 18+ line comes before the number; C6, exact DLT steps; C7, the deletion page and the Data safety answers; C8, breach duties; C9, a "Not you?" line in each SMS, and the code text names both uses; C10, a typed code is always accepted, and the Digital Credentials API is under "Not now".
- **Cut after the simplicity review** (each cut keeps every required protection): M0, forgot PIN by code only on a bound phone, everything else to staff, which removes the 72-hour wait, "Stop it", the dormant rule, "Start fresh" and detached accounts; M1, the advisory lock instead of extra counters; M2, the top-3,000 list and the own-number windows instead of hand-written rules; M3, no ticket; M4, no PIN answer and no intent field in /start; M5, no GET /v1/me/sessions and no label (P018 owns the devices list); M6, no global ceiling and no per-code cap; M7, change PIN goes through runCommand; M9, no failedTries; M10, no accounts.status; M11, no SMS User Consent API; M12 and M13, citations fixed and conflict rows merged.
- **Refused, because no cited rule requires them (D15):**
  - S10, a wait before a reset on a bound phone takes effect. NIST §4.2 treats this reset as binding a new authenticator; that binding's duty is the §4.1.2.1 notice, which pin_changed carries. The payout hold covers money. The risk is listed in section 11.
  - S14 in part, a 1-hour shared-session lifetime. The 1-minute background drop already ends the shared session in the app, and NIST §2.2.3 is a SHOULD, documented under ASVS 7.1.1.
  - M5 in part, keeping the session label in P007: no P007 screen shows it.

## 13. What other pockets carry
- **P001-A.Q** (D-195): the measurements of section 6 (Hashing). Its ledger title, its report heading "Sign-in: the cost of hashing a PIN" and its status (todo) stay; its "what it proves" cell in reports/P001-A.md gains "at most 2 hashes in flight: hashes a second and other thread-pool delay (D-196)".
- **P002-A.N** (rate-limit primitive): the buckets of section 6, with IPv6 addresses sharing one bucket per /64.
- **P005-A.T** (log-redaction scanner): the keys and masks of section 7 (Logs).
- **P006-A.1H and P006-A.1M:** the storage, shared-token and sign-out rules of sections 2.8, 2.9 and 8.
- **P007-A.A to P007-A.D:** the restatement for the owner (CLAUDE.md:287) and the contracts: 9 endpoints, 4 tables and the nine re-aimed tests (section 10). P007-A.B records D-196 in place of the books' Keycloak choice (P007.md:76).
- **P007-A.P** (outbox effects): the SMS send is the first remote supplier call, so the outbox engine arrives here, and its 13 tests (P004-A.H to P004-A.M) are ported first (D-181; C-013).
- **P007-A.OTP** (new, built before P007-A.Y): the code pipeline: otp_challenges with a random salt, the per-number lock and limits, sends through the outbox and the identity file, the test sender, the two SMS notices, and production refusing to start without the real sender.
- **P007-A.PIN** (new, built before P007-A.Y): Argon2id with the pepper, the top-3,000 and own-number refusals, 5-try locks per path counted before the compare, hashing limits, change PIN, and forgot PIN on a bound phone.
- **P009** (A03): the age decision binds to the verified challenge (CE p66). Sign-up needs 'eligible', and there is no default. Production answers 'missing' until P009 is built.
- **P018** (G14): GET /v1/me/devices lists sessions rows (there is no devices table), and P018 adds the label and ending a single session. R4 (P018.md:33) is already met for "Sign out all devices", which asks for the PIN.
- **P047** (C09, payout holds): a payout-detail change soon after a pin.reset is held.
- **P080** (deletion): the static account-deletion page for Play, published by the owner. Deletion leaves sign-in audit rows until 1 year after each event, and at least 180 days after the deletion.
- **P081:** staff decide the three reasons (forgot_pin, number_reissued, lost_number). Detaching a re-issued number's old account while keeping its work adds accounts.status, with its first user. R1 (P081.md:30) also keys on the latest pin.reset. Staff can sign an account out everywhere (ASVS 7.4.5).
- **P100-A.SMS** (new, before the launch gate P100-A.J; pulled forward when OA-09 is done): the builder's items of section 9, with the six DLT template ids, REVIEW_PHONE and REVIEW_CODE.
- **P100-A.J:** the launch gate checks one real send and the fail-closed start. **P100-A.L:** Play sign-in details in English (OA-10); Data safety lists the phone number and the device ID, and gives the deletion URL. **P100-A.M:** the notice, consent, retention, Grievance Officer and CERT-In contact (OA-06). **P100-A.N:** the four secret names. **P100-A.P:** the runbook ends all sessions (ASVS 7.4.5) and holds the key-leak steps.

## 14. Real SMS: the owner's steps, timings and prices (OA-09)
- **Why:** the codes and notices of section 9 need a registered business, an SMS supplier and two keys. In India, business SMS needs DLT registration, which includes "physical verification of the entity" and "biometric authentication of the authorized person of the entity" (TRAI regulation of 12 Feb 2025, trai.gov.in/sites/default/files/2025-02/Regulation_12022025.pdf).
- **Needed by:** before any server with sign-in runs outside tests (a live preview or production), and at the latest P100-A.SMS, before the launch gate P100-A.J. The API refuses to start without the keys. OA-06's sign-in items (section 16) are needed by the same date.
- **Steps:**
  1. Choose the business that sends the messages: the same legal entity that offers Tribe and that the privacy notice names [inferred: TRAI's Service message is sent "by a Sender to (i) its Customer"]. Exotel's guide says Jio offers a "Sole Proprietor" type.
  2. Register that business as a Principal Entity on one operator's DLT portal (Jio, Airtel, Vi or BSNL). This involves the physical verification, the biometric check of the authorised person, and "linking of the entity with a unique mobile number" (TRAI 2025, Schedule-I 1(4)(c)).
  3. Register one header (the sender name) for Service messages (suffix -S), and the six templates of section 3 in category Service (TRAI 05 of 2026).
     - The 30 % fixed-content rule applies only to templates with "more than three variables". Ours are 91 to 100 % fixed [measured].
     - Headers and templates unused for "ninety days" are deactivated (TRAI 2025, 4(1)(h) and 4(3)(i)), so register close to the first send, or ask the operator to reactivate them.
     - The owner may change the Hindi words; the session checks that each still fits one SMS (70 units).
  4. Choose the SMS supplier and open its account.
     - Prepaid credits only, with no automatic top-up, and a low-balance alert to the owner's email. OWASP API4:2023: "Configure spending limits for all service providers/API integrations".
     - Suggested: MSG91. It has the lowest published price found, and it accepts our own code: "pass your own value in `otp`" (docs.msg91.com/otp/sendotp.md). Exotel or Gupshup fit the same file.
     - Complete its KYC. Sign its data-processing contract (logs kept one year, then erased). Link it to the DLT registration as the telemarketer.
     - Buy the smallest pack first. P100-A.SMS measures delivery on real phones before more is bought.
  5. Paste two values in DigitalOcean (the app's settings, environment variables, encrypted):
     - SMS_API_KEY: the supplier's API key;
     - AUTH_PEPPER: 32 random bytes the owner creates once on their own computer, for example with `openssl rand -base64 32`.
     - Keep a copy of AUTH_PEPPER in a password manager. If it is lost or changed, every PIN stops working and everyone must reset by SMS. If both the pepper and the database leak, PINs can be guessed offline [inferred]. Never send either value in chat.
  6. Tell the session the six template ids and the header name. They are not secret. The build then adds the supplier's sender (P100-A.SMS).
  7. Real-phone check: the owner signs up on their own phone with their own number and types the code received. Entering a one-time code is owner-only (CLAUDE.md section 8).
  8. If a key leaks, tell the session at once. It rotates the SMS key; for the pepper, it forces a PIN reset by code, with an in-app notice. Report to CERT-In "within 6 hours of noticing such incidents" (CERT-In Directions of 28 Apr 2022). From May 2027, also report to the Data Protection Board within 72 hours, and to each affected person (DPDP Rules r.7).
- **Cost:**
  - DLT: about ₹5,000 + GST a year (₹5,900 with GST) on Jio, renewed every year [documented, secondary sources]: technodg.com/news/jio-subscription-validity-and-annual-renewal-notification-for-dlt-registrations.html ("an amount of Rs.5000.00 + GST needs to be paid to Jio yearly"); smscountry.com/blog/jio-dlt-registration-guide/ ("₹5,900 including 18% GST (annual)"); Exotel's guide, developer.exotel.com/docs/sms-support/dlt-entity-registration ("approximately Rs. 5,900 + GST"). The portal shows the price before paying.
  - SMS: ₹0.25 to ₹0.18 per SMS + 18 % GST (msg91.com/in/pricing/otp) [documented]. Each notice is one SMS.
  - Example: 15,000 SMS a month cost ₹3,300 + GST = ₹3,894 [pack price documented; GST inferred].
- **Time:** operator approval takes 3-5 business days (Jio, Vi), 5-7 (Airtel) and 5-10 (BSNL), per Exotel's guide [documented]. With the header and templates, about 1-2 weeks in all [guessed].
- **If no answer:** no server with sign-in starts. The build and its tests continue with the test sender, and every sign-in screen can be seen in demo mode.

## 15. The Play review login: the owner's steps (OA-10)
- **Why:** Google's reviewers must be able to sign in. Play: "Your sign-in details must be accessible at all times, reusable, and valid regardless of user location." Play: "if your app typically requires a 2-Step verification code or One-time password, make sure to provide reusable login credentials that can bypass these requirements" (support.google.com/googleplay/android-developer/answer/15748846). Tribe sends codes only to +91 numbers, so reviewers abroad cannot receive one.
- **Needed by:** the first Play release that Google reviews (P100-A.L).
- **Steps:**
  1. Get a spare Indian SIM, used only for review.
  2. Sign up in Tribe with it: the code arrives on that SIM. Pass the 18+ step and set its PIN. Put no real data in this account.
  3. Choose a fixed 6-digit review code that is not easy (not one that is refused as a PIN).
  4. Paste REVIEW_PHONE (the number) and REVIEW_CODE as secret values in DigitalOcean, as in step 5 of section 14.
  5. In Play Console, where it asks for sign-in details for review, enter the number, the code and the PIN, in English. Play: "Your sign-in details must be provided in English."
- **Security:** the code works only for that number; the PIN is still needed; every use writes an audit row, and the review SIM gets an SMS when a new phone signs in; the account holds no real data. How the server treats the review number: section 3.
- **Cost:** the SIM's plan only.
- **If no answer:** the app cannot pass Play review. Nothing else waits.

## 16. Sign-in items for counsel (OA-06)
Needed before anyone other than the owner signs in: a live preview shared with others, or the launch.
- **Until DPDP's rules apply (May 2027):** the rules apply "eighteen months after the date of publication" (DPDP Rules 2025 r.1(4)). Until then, the SPDI Rules 2011 under the IT Act apply (wipo.int/wipolex/edocs/lexdocs/laws/en/in/in098en.pdf).
  - Under them a PIN is sensitive data. r.2(1)(h): "'Password' means a secret word or phrase or code or passphrase or secret key". r.3 lists "(i) password".
  - They ask for a published privacy policy (r.4).
  - They ask for consent "in writing through letter or Fax or email ... before collection of such information" (r.5(1)). Counsel decides how this applies in an app.
  - They ask for a Grievance Officer whose "name and contact details" are published (r.5(9)).
- **From May 2027 (DPDP):** the notice must "be presented and be understandable independently of any other information" (r.3(a)).
  - The build drafts the itemised notice block for the Number screen. It lists the number; a device ID (the SHA-256 of a secret the app makes); the IP address, used for limits; sign-in times and failed tries; the 18+ result; and the SMS supplier, as processor. It gives purposes, retention, and links to deletion, rights, contact and the Board.
  - Counsel writes the final words and chooses the basis: consent under s.6, or a legitimate use under s.7(a).
- **Retention:** sign-in logs are kept 1 year from each event (r.6(1)(e), r.8(3)), and at least 180 days after an account is cancelled. IT Rules 2021 r.3(1)(h): "retain his information for a period of one hundred and eighty days after any cancellation or withdrawal of his registration". Automatic deletion of real data starts only when the owner approves (CLAUDE.md:388).
- **The SMS supplier's data-processing contract:** logs are kept one year, then erased (r.8(3)).
- **The account-deletion web page Play asks for:** "provide a web link resource where users can request app account deletion and associated data deletion" (support.google.com/googleplay/android-developer/answer/13327111). It is built in P080 on the static site (D-189), and the owner publishes it.
- **CERT-In:** a Point of Contact, and incident reports "within 6 hours of noticing such incidents" (CERT-In Directions of 28 Apr 2022, cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf).
- **Questions for counsel:**
  - From May 2027, is a self-declaration of age needed before the number is sent?
  - Does one account takeover count as "Unauthorised access to social media accounts" (CERT-In Directions, Annexure I)?
