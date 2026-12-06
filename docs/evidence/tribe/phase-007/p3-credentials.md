# Tribe 7 P3 · Credential overlap rotation and degraded startup (CS-231, REQ-7/REQ-8, JRN-4/JRN-5) [observed 2026-12-03 UTC]

- **Model** (`modules/integrations/credentials.py`): each provider's credentials are three env names, `CURRENT`, `NEXT` and `OVERLAP_UNTIL` (ISO UTC). Values are never printed, recorded or returned.
  - **Overlap:** while `now < OVERLAP_UNTIL`, both `CURRENT` and `NEXT` are accepted.
  - **After the overlap:** only `NEXT` is accepted.
  - **No valid overlap end:** a `NEXT` without one is not trusted.
- **JRN-4** (`test_overlap_accepts_both_then_only_the_new`): during the overlap, old → 200 and new → 200. After it, old → **401** with no record written, and new → 200.
- **Startup check:** `check_all()` runs as the integrations router's startup handler and never raises.
  - **What fails it:** a malformed credential (shape: 32–512 printable characters), or a `NEXT` without a valid overlap end.
  - **Effect:** the provider is marked degraded, which makes it unusable (kill switch effectively off) and its webhooks return 404.
- **JRN-5 in a real process:** a second `uvicorn server:app` on 127.0.0.1:18012 with `INTEG_TEST_WEBHOOK_SECRET` set to an invalid value.
  - It started; `/api/` → **200**.
  - `/api/v1/integrations/status` showed `test.webhook: degraded`, with every other provider unchanged.
  - The log has one `degraded` warning naming the variable, and 0 occurrences of the value.
  - The same case runs in-process in `test_invalid_credential_at_startup_degrades_but_the_app_starts`.
