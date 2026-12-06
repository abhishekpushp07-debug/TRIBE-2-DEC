# T9-P2 · CS-006 Security lock (REQ-13..REQ-18) · Results (2026-12-03)
- Code: `identity/security.py` (lock, a compare-and-set unlock, show, audit, CLI). `identity/sessions.py`:
  `authenticate` refuses a LOCKED account (every authenticated request and the socket; no flag); `refresh` refuses
  it; `start_session` refuses it after the proof with the locked message, plus a re-check fence after the insert.
  `actor.py` is unchanged.
- Order (REQ-13, inferred from code, measured by the tests): state + version → audit → revoke (bulk: sessions
  revoked, tokens deleted, `policy_epoch` +1).
- Tests (measured): `tests/test_t9_p2_lock.py` 5 passed (JRN-8, JRN-9, unlock then sign in again, Q-3, CLI).
- Q-3 (measured, in-process, 5 runs × 3 sessions + sockets): 0.503-0.506 s, max 0.506 s (Must 5 s). Live
  (CLI start included): 1.0 s.
- REQ-18 (measured): lock and unlock move only `security_version`; `identities_version` and `age_state` stay put.
  `policy_epoch` moves as the Tribe 8 revocation signal.
- Audit (measured): `lock {reason, security_version, operator}`, `unlock`, `unlock_refused {expected, current}`, and
  `sign_in_refused_locked {provider}`. No email, token or code.
- Saved checks (measured): harness read-only exit 0, hygiene clean; identity 37, platform_flags 41,
  platform_release 47, C2+C3x 26; P0+P1+P2 17 passed.
- Live on preview with the real CLI (measured): `live_probes.json` 5/5, 2 sink codes.
