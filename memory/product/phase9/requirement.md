# Tribe 9 — Accounts and sessions II

- **Phase version:** phase-9
- **Overall goal:** Three things, built on the Tribe 8 account and sessions:
  - Students can see and end their own signed-in devices.
  - Students can keep a backup way in, so they never lose their account when a college email stops working.
  - The operator can lock a compromised account at once, and a stale approval can never reopen it.
- **Pocket cards:** `plan/tribe/pockets/tribe-009.md` (CS-004, CS-005, CS-006).
- **Source:** EP-PROMPTS-04, PB p.36–41, AR p.130–135.
- **Decisions:** D-02 (both sign-in methods), D-03 (18+), D-33 (one 404 shape), D-35 (functionality first, UI polish later), D-36 (Tribe 9 choices).
- **Starts from:** candidate T8-C4 (`811f9e0`), which includes:
  - accounts `identity_accounts`, with `acc_` + ULID IDs, `age_state` and `policy_epoch`;
  - identities `identity_identities`, keyed `<provider>:<subject>`;
  - sessions `identity_sessions`, with `ses_` + ULID IDs, `device` (one of ios, android, web or unknown), `created_at`, `last_used_at` and `revoked_at`;
  - the actor context `modules/identity/actor.py`, a shared contract;
  - sign-out within 5 s on the API and the socket;
  - cookie and CSRF transport on the web.

**Pockets, in order, one commit each.** CS-006 comes before CS-005, because the CS-005 race needs the lock (D-36).
- **P0** · Web session survives a reload after the access token expires: the backend contract, a carry-over from 8w.
- **P1** · CS-004 · List and manage my devices.
- **P2** · CS-006 · Lock a compromised account, with fencing.
- **P3** · CS-005 · Recover access with a backup email.
- **P4** · Mobile screens for P1–P3: functional, using existing tokens, with no redesign (D-35).
- **Then 9w** (web agent, D-31): web parity for P0–P4.

## Functional requirements

### P0 · Web reload
- REQ-1 [unwanted] If a web visitor reloads after the 15-minute access token has expired while the refresh token is still valid, then the system shall restore the session and a fresh CSRF token without showing Welcome.
- REQ-2 [always] The system shall keep CSRF protection on every state-changing request. The refresh path is accepted only from an allowlisted origin (REQ-29 of Tribe 8), and no access or refresh token is ever readable by JavaScript.

### P1 · CS-004 · Devices
- REQ-3 [event] When a signed-in person opens Devices, the system shall list only that account's active sessions. Each entry shows:
  - its ID (`ses_…`);
  - its label;
  - its device kind;
  - a created-at band and a last-active band;
  - whether it is this device.
- REQ-4 [always] The system shall never return IP addresses, tokens, token digests, user agents or exact timestamps in the device list. The created-at and last-active fields are bands: `now` (within 5 min), `today`, `this_week`, `this_month` or `earlier`.
- REQ-5 [always] The system shall order the list by last activity, newest first, breaking ties by session ID, so the order is stable across calls.
- REQ-6 [event] When a person renames one of their devices, the system shall store a label normalised once on write:
  - Unicode NFC;
  - control, bidi-override and zero-width characters removed;
  - whitespace collapsed and trimmed;
  - 1–40 characters.
- REQ-7 [unwanted] If a label is empty or longer than 40 characters after normalisation, then the system shall refuse it with a 422 problem and keep the old label.
- REQ-8 [unwanted] If a stored session has a missing timestamp or an invalid label (old or imported data, CS-004 race), then the system shall still list it. A missing timestamp gets the `earlier` band, an invalid label falls back to no label, and the order stays stable.
- REQ-9 [event] When a person ends one of their other devices, the system shall revoke that session through the Tribe 8 revocation path. Within 5 s, that session's requests are refused and its socket is closed.
- REQ-10 [event] When a person chooses "Sign out all other devices", the system shall revoke every other active session of the account and keep the current one.
- REQ-11 [unwanted] If a person names a session that is not theirs or does not exist, then the system shall answer the canonical 404 (D-33). It looks the same in both cases and changes nothing.
- REQ-12 [always] The system shall keep the list bounded: at most 50 entries per page, using a keyset cursor.

### P2 · CS-006 · Security lock
- REQ-13 [event] When the operator locks an account through the operator command line, the system shall take these steps in this order:
  1. set `security_state = LOCKED` with a reason code, raising `security_version` by 1;
  2. write an audit record that holds no credentials;
  3. revoke every session of the account.

  Within 5 s, all its requests and sockets are refused or closed.
- REQ-14 [state] While an account is locked, the system shall refuse every new sign-in completion, refresh and session start for it. It shows "This account is locked for safety. Try again later." only after the person has proved they control the email or Google account.
- REQ-15 [event] When the operator unlocks an account, the system shall require the expected current `security_version`, check it with a compare-and-set, set `ACTIVE` and raise the version by 1.
- REQ-16 [unwanted] If an unlock or reactivation carries an older `security_version` than the current one (CS-006 race: a stale approval event), then the system shall refuse it, record the refusal in the audit and keep the account locked.
- REQ-17 [always] The system shall enforce the lock at the server on every authenticated path. The lock is not behind a feature flag.
- REQ-18 [always] The system shall keep separate versions:
  - the security state changes only `security_version`;
  - the identity set changes only `identities_version`;
  - `age_state` is unchanged in this phase.
  - A missing version reads as 0. This is additive, with no migration (EP-04).

### P3 · CS-005 · Recovery
- REQ-19 [event] When a signed-in person adds a backup email, the system shall send a 6-digit code to that address. The code is scoped to "add to this account", bound to the requesting session, valid for 10 minutes and single-use, and it follows the Tribe 8 code limits.
- REQ-20 [event] When the code is confirmed, the system shall add the address as a second `email_otp` identity of the same account and raise `identities_version`.
- REQ-21 [unwanted] If the address already belongs to any account, then the system shall refuse with "This email can't be added." This message shows only after the code proves the person controls the address.
- REQ-22 [event] When a person signs in with a backup email, the system shall open the same account. This extends Tribe 8 REQ-3: a verified email matching any email identity of an account links to that account.
- REQ-23 [always] The system shall allow at most 3 identities per account: up to 2 emails and 1 Google.
- REQ-24 [unwanted] If a person tries to remove their only remaining sign-in method, then the system shall refuse and keep it.
- REQ-25 [unwanted] If a recovery or backup-email sign-in completes at the same moment the account is locked (CS-005 race), then the system shall let the lock win. No session stays alive afterwards, and the audit records the refused completion without credentials.

### P4 · Mobile
- REQ-26 [event] When a signed-in person opens Profile, the system shall show "Devices" and "Sign-in methods" next to the masked email and "Sign out".
- REQ-27 [event] When Devices opens, the system shall show this device at the top marked "This device", the other devices with label and activity band, rename, "End" per device, and "Sign out all other devices".
- REQ-28 [event] When Sign-in methods opens, the system shall show each method masked (email first letter + domain, or "Google"), "Add backup email" (email → code) and "Remove" where allowed.
- REQ-29 [always] The system shall use English + Hindi strings from the canonical table for every new label, and keep the five-tab shell, flags and design tokens unchanged. Screens are plain and functional (D-35).

### Boundaries
- **Copy note (T9-R3 ruling, 2026-12-03):** UI strings follow the established copy rule in `mobile/src/i18n/__tests__/strings.test.mjs`, so they never end with "." or "।". Quoted sentences here are matched word for word, without the final period. API problem messages keep their punctuation.
- REQ-30 [always] The system shall change only:
  - `backend/modules/identity/`
  - `backend/modules/platform_flags/registry.py` (new keys `identity.devices` and `identity.backup_email`, on in preview and off in production)
  - `backend/tests/`
  - `mobile/src/features/auth/`
  - `mobile/src/i18n/` (new keys)
  - the new mobile routes for Devices and Sign-in methods under Profile
  - `docs/`
  - A change to `actor.py` is a shared-contract change: impact list plus a regression of every guarded route.

## Quality requirements
```
Q-1  Tag: Safety.Isolation
     Scale: count of changed files outside REQ-30
     Meter: git diff --name-only against 811f9e0
     Must: 0
     Plan: 0
Q-2  Tag: Speed.DeviceList
     Scale: p95 ms for GET devices, server side, account with 20 sessions
     Meter: 200 synthetic runs
     Must: 300 ms
     Plan: 80 ms (estimate)
Q-3  Tag: Security.LockRevocation
     Scale: seconds from lock until every session's requests and sockets are refused
     Meter: 5 timed runs, 3 sessions each
     Must: 5 s
     Plan: 1 s
Q-4  Tag: Privacy.DeviceData
     Scale: count of IPs, tokens, digests, user agents, exact timestamps or unmasked emails in device and sign-in method responses, logs and evidence
     Meter: hygiene scan + response schema test
     Must: 0
     Plan: 0
Q-5  Tag: Correctness.LockWins
     Scale: sessions alive after a lock raced against a backup-email completion
     Meter: 50 concurrent rounds
     Must: 0
     Plan: 0
Q-6  Tag: Security.RouteOracle
     Scale: probes where a new route with its flag off, or another account's session, differs from a non-existent route
     Meter: the T8-C3x probe extended to the new routes
     Must: 0
     Plan: 0
```
