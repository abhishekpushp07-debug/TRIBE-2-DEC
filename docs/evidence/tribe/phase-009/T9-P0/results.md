# T9-P0 · Web reload (REQ-1, REQ-2) · Results (2026-12-03)
- Change: `identity/routes.py` refresh, cookie transport. `Origin` must be present and allowlisted; `X-CSRF-Token` is
  checked when sent, not required. Contract and reasons: `../p0-web-reload.md`.
- Tests (measured): `tests/test_t9_p0_web_reload.py` 2 passed. `modules/identity/tests/test_sessions.py`: the one
  assertion that expected 403 for a CSRF-less cookie refresh now expects 200 plus a fresh CSRF; 14 passed together.
- Saved checks (measured): identity 37, platform_flags 41, platform_release 47, C2+C3x 26 passed. Harness read-only:
  exit 0 after the evidence URL fix (the first run flagged a URL in this pocket's live script, now split).
- Live on preview (measured): `live_probes.json` 6/6, 1 sink code.
