# T17-R1: avatar error copy and the driver log guard

## 1. Avatar error copy (REQ-97)
Every avatar failure message now says the current photo stays, in English ("your current photo stays") and Hindi
("आपकी मौजूदा फ़ोटो बनी रहेगी"). None has final punctuation.

| Code | Key |
|---|---|
| `avatar_corrupt` | `profile.photo.corrupt` (reworded) |
| `avatar_type_mismatch`, `type_mismatch`, `type_not_allowed` | `profile.photo.type` (reworded) |
| `avatar_too_large_image` | `profile.photo.tooLarge` (reworded) |
| `too_large` | `profile.photo.tooBig` (reworded) |
| `storage_quota` | `profile.photo.quota` (reworded) |
| `avatar_upload_invalid` | new `profile.photo.uploadInvalid` |
| `profile_conflict` on the photo | new `profile.photo.conflict` (the text-field conflict prompt is unchanged) |
| `storage_unavailable`, `storage_paused` | `profile.photo.unavailable` (already said it) |
| network and anything else | `profile.photo.failed` (already said it) |

- `photoMessageKey` in `mobile/src/features/profile/logic.ts` now maps `avatar_upload_invalid`, and maps a photo
  conflict to the photo key. A network failure also maps to `profile.photo.failed`.
- New unit test: `T17-R1 (REQ-97): every avatar failure says the current photo stays, in English and Hindi`.
  - It covers 12 codes, plus a network failure and a 500.
  - For each, the English and the Hindi message must carry the phrase, with no final punctuation.
- Lint fix, from P3: P3's added tests in `profile/__tests__/logic.test.mjs` had one eslint error (`Buffer` not
  defined) and three import-order warnings. My P3 report said 0 errors because I ran eslint before appending those
  tests. Now: `node:buffer` is imported and the imports are at the top.

## 2. Driver log guard
- `backend/server.py`, right after `logging.basicConfig`: `DRIVER_LOGGERS = ("pymongo", "motor")`, each set to
  `max(INFO, root's effective level)`. They are never below INFO, whatever the root logger is later set to, in
  every environment (preview and production run the same `server.py`).
- New `backend/tests/test_t17_r1_driver_logs.py`, with two tests:
  - In the test process, after importing `server` and setting the root logger to DEBUG, none of `pymongo`,
    `pymongo.command`, `.connection`, `.serverSelection`, `.topology`, `motor` or `motor.motor_asyncio` is
    `isEnabledFor(DEBUG)`.
  - A fresh process that calls `logging.basicConfig(level=DEBUG)` **before** importing `server` gives the same
    answer: `[]`.

## Checks
- Mobile: `node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"` gives 50 pass,
  0 fail (P3 had 49, plus the new REQ-97 test). `tsc --noEmit` is clean.
  - `eslint app src`: 0 errors and 2 warnings, both in the vendored `src/flags/vendor/noble-ed25519.ts`, which is
    unchanged.
- New backend tests: `tests/test_t17_r1_driver_logs.py` gives 2 passed.
- Full suite, `python -m pytest -q` from `backend/`, ran three times:
  - **Run 3 (the reported result): `888 passed, 6 skipped, 266 warnings in 862.02s`, exit 0.**
  - Run 1: 1 failed. `modules/integrations/tests/test_client.py::test_q3_p99_to_fallback_when_the_provider_stalls`
    had p99 251.64 ms against a limit of 220. I ran the gates and curl during that run.
  - Run 2: 1 failed. `tests/test_t14_p2_dlq.py::test_jrn20_q3_q8_poison_entity_does_not_hold_up_2000_healthy_events`
    had p95 5.06 s against a limit of 5.
  - Both are wall-clock thresholds in T13/T14 tests that R1 does not touch. Alone they pass: 3/3 and 2/2.
  - Flagged as a candidate for a later deterministic repair, like T16-R1. Not done here, because it is out of scope.
- Gates: API contract and events `"findings": []`, `"ok": true`. Policy gate `{"findings": []}`.
- `routes_digest` (live) is unchanged: `sha256:899895d9ab566845c4aaf74142f9aced5e26f7283a4c3e7dcd2a2d8b532c8b42`.
  R1 adds no routes.
- Harness `--profile read-only`: exit 0, hygiene clean (`run_20261205t043212z_ce20ba.json`).
- Events `ops status`: every `paused` is false, `scopes` is `{}`, no alarm.
- Storage breaker: `closed`, not forced (automatic).
- Real storage writes in R1: 0.
