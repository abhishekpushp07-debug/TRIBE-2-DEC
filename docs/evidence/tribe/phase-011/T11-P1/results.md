# T11-P1 · CS-157 idempotent mutations: results

## Impact list (shared contract)
- **New:** `backend/modules/platform_api/` (`idempotency.py` middleware + registry; `migrations.py` baseline for the `api_idempotency` TTL index).
- **`server.py`:** `IdempotencyMiddleware` registered *before* CORS, so it runs inside it (preflight and CORS headers unchanged on replays).
- **`identity/routes.py`:** start-up creates the TTL index; 10 routes opted in. Actor scope: `signout`, `devices` rename / end / signout-others, `methods/email/verify`, `methods/{id}` remove. Anonymous scope (`sha256(route + subject)`): `email/verify` (email), `google/exchange` (session id), `session` (ticket), `refresh` (refresh token, body or cookie).
- **Excluded:** both code requests (`email/request`, `methods/email/request`), because a resend must send a new code. The header is ignored there.
- **Consumers:** Expo client (P4) and the web mirror (11w). No header means behaviour is byte-identical (REQ-5), so old clients are unaffected.
- **Tests adjusted:** `tests/test_t10_p1_schema.py` knows the 12th baseline (`platform_api.0001_baseline_idempotency_ttl`) and that the app start creates it.
- **Routes:** none added; `routes_digest` is `sha256:640c1631…7fed`, unchanged.

## Results
| Check | Result |
|---|---|
| `tests/test_t11_p1_idempotency.py` | 6 passed; Tribe 8 + 9 + 10 suites with it: 137 passed |
| Q-1 (in-process): 50 concurrent same-key PATCH + 5 repeats | 1 effect, **0 duplicates**; 409s are `idempotency_in_progress` + `Retry-After: 1` |
| Q-1 (live preview, `live_probe.json`) | 50 concurrent → 1 fresh effect, 49 `409 in_progress`; 0 duplicates |
| JRN-1 | 5 repeats → 200, same body, `Idempotent-Replayed: true` (unit and live) |
| JRN-2 | same key + other label → `409 idempotency_conflict` (canonical problem), first label kept |
| JRN-3 | no header → both run, no replay header; a bad key → `400 invalid_idempotency_key` |
| At rest | stored bodies AES-GCM encrypted (key from `IDENTITY_TOKEN_PEPPER`, bound to record id); tokens and subject not in the raw record; `expires_at` = claim + 24 h, TTL index |
| Final vs not final | a crash or 5xx deletes the claim; the retry runs (tested) |
| Scope | the same key for two actors is independent (tested) |
| Live accounts | devhelp-style, 0 sink codes |
