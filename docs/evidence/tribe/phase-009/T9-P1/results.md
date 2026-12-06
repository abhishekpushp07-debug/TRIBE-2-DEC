# T9-P1 · CS-004 Devices (REQ-3..REQ-12) · Results (2026-12-03)
- Code: `identity/devices.py` (bands, labels, a two-part keyset, ending through `sessions.revoke_family`). Four routes
  in `identity/routes.py` behind `identity.devices`. `platform_flags/registry.py` v5 adds `identity.devices` and
  `identity.backup_email`, both public and off by default. Preview rules were set with the flags CLI (on in preview;
  measured: live `/api/v1/flags` shows both on, registry_version 5). Harness `added_routes.py` declares the new routes.
- Tests (measured): `tests/test_t9_p1_devices.py` 10 passed (JRN-2..7, REQ-12 paging, flag off, CSRF, Q-2).
  `test_tribe5_flags_api.py` PREVIEW_ON now includes the 2 new keys.
- Q-2 (measured, in-process, 200 runs, 20 sessions): p50 2.4 ms, p95 3.0 ms, p99 3.2 ms (Must 300).
- Q-4 (measured): the response keys are exactly `id, label, device, created, last_active, current`. No token, IP,
  user agent or ISO time appears in responses (test + live). The query projects only those fields.
- Q-6 (measured): the C2/C3x probe walks the new routes too: 0 differences, strict 0. Another account's session or a
  made-up ID gives the same canonical 404 (test + live).
- Saved checks (measured): harness read-only exit 0, hygiene clean; identity 37, platform_flags 41,
  platform_release 47, C2+C3x 26; P0+P1+tribe5 32 passed.
- Live on preview (measured): `live_probes.json` 5/5, 2 sink codes. The ended device's socket closed in 0.56 s.
- Not handled (inferred): the device kind comes from the client's `device` field at sign-in, as in Tribe 8. A
  missing value is `unknown`.
