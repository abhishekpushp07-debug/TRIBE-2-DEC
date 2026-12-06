# T9-P3 · CS-005 Backup email (REQ-19..REQ-25) · Results (2026-12-03)
- Code:
  - `identity/email_otp.py`: an optional code scope `add:<session_id>` (separate storage key and digest, so it can't
    be used to sign in or from another session); same limits; mail text "code to add this email to your account".
  - `identity/accounts.py`: `list_methods`, `check_room`, `add_email` and `remove_method`, fenced by a
    compare-and-set on `identities_version`. A racing change is undone and answers "Try again." Removing the account's
    display email moves it to the remaining email. REQ-22 linking: a verified email that matches a backup email
    identity links Google to that account, within the cap of 1 Google identity.
  - `identity/google.py`: the 18+ hint knows backup-email links.
  - `identity/routes.py`: 4 routes under `/api/v1/auth/methods`, behind `identity.backup_email`.
  - `tests/identity_sink.py`: `add-code` (preview and test addresses only).
- Tests (measured): `tests/test_t9_p3_backup_email.py` 8 passed (JRN-10, scope and session binding, JRN-11,
  Google cap/link, primary removal, JRN-13, JRN-12/Q-5, flag off).
- Q-5 (measured, 50 rounds, a 0-6 ms lock jitter so both orders happen): 0 sessions alive. Runs: 24 refused +
  26 issued-then-revoked, and 17 + 33. Every refused completion is audited `sign_in_refused_locked`.
- JRN-13 (measured): lock and unlock move only `security_version`; add and remove move only `identities_version`;
  `age_state` never changes.
- Q-6 (measured): the extended probe now walks 38 /api routes, 0 differences, strict 0. Another account's method ID
  answers the same canonical 404 as a made-up one (test + live).
- Saved checks (measured): harness read-only exit 0, hygiene clean; identity 37, platform_flags 41,
  platform_release 47, C2+C3x 26; P0..P3 25 passed.
- Live on preview (measured): `live_probes.json` 6/6, 5 sink codes. One real add-code email went to a reserved
  `@resend.dev` address through the API request route.
- Concern (inferred): if an account already has a Google identity, a different Google account with the same
  verified email as one of its backup emails is not linked; it would start a new account after 18+. This keeps the
  cap of 1 Google identity (REQ-23).
