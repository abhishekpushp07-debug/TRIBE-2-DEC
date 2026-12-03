# Tribe 5 · P2 and P3 · Evaluation, guard, signing, changes, emergency off

Labels: **observed** = this phase's runs, 2026-12-03 (UTC), preview pod.

## P2 [observed]
- **Evaluation:** `evaluate.py` is pure and fail-closed; the rule order is in decision 0007. Tests: `modules/platform_flags/tests/test_eval_guard.py`.
- **Fail-closed matrix (Q-2): 109 cases, 0 feature-on results.** All 16 lane features (plus the test feature) are first switched **on** by an environment rule. A control test proves that snapshot really turns them on. Then each case must come out off:
  - 36 malformed or erroring snapshots
  - 20 unknown keys
  - 48 old or invalid client versions (`0.9.9`, `0.0.1`, empty, missing, `abc`, `1.0`, `1.0.0.0`, `v1.0.0`)
  - 5 dependents whose prerequisite is off
- **Guard:** `require_flag` plus `FlagRoute`.
  - **Off:** `GET` and `POST /api/v1/flags/test/guarded` return 404 `application/problem+json` with body `{"type":"about:blank","title":"Not Found","status":404,"instance":…}`. The database's collection list is unchanged, and `flags_probe_writes` holds 0 documents.
  - **On for CAMPUS_A:** `POST` writes exactly once, while CAMPUS_B still gets 404.
  - **Database unreachable:** every guard returns 404 and `/flags` returns everything off.
- **Signing:** `GET /api/v1/flags` is in the OpenAPI schema and declared in `added_routes.py`.
  - The preview returns `signed: true, alg: Ed25519, kid: preview-1`. The payload carries all 24 registry keys.
  - With defaults, exactly the five `shell.*` keys plus `safety.reporting` are on.
  - The signature verifies against the preview public key, and a payload edited to turn `platform.flag_probe` on fails verification.
- **Key handling:**
  - **Key file:** the private key is in `backend/flags_signing.preview.env`, mode `600`. `git check-ignore -v` gives `.gitignore:92:*.env	backend/flags_signing.preview.env`.
  - **Never exposed:** the value was never printed, never committed and never written to evidence. Only the env names `FLAGS_SIGNING_KEY` and `FLAGS_SIGNING_KID` appear.
  - **Public key:** only the public key leaves the file, into `mobile/src/flags/trusted_keys.ts`.

## P3 [observed]
- **CLI:** `python -m modules.platform_flags.cli` with `set`, `emergency-off`, `emergency-clear`, `list` and `audit`.
  - Each change inserts one `flags_audit` entry: operator, action, key or target, scope, match, old, new, reason, UTC time. It also bumps `flags_meta.epoch`.
  - Account and campus overrides must expire within 30 days; `31d`, no expiry, a malformed expiry, an unknown key, a bad campus and a missing operator or reason are all refused.
  - A refused change writes no audit entry.
  - The code never updates or deletes the audit collection (static test).
- **Expiry:** a 2-minute campus override is on at +1 min and off at +2 min 1 s.
- **Emergency off:** by key and by risk class (`protected`), while `safety.reporting` stays on (exempt).
- **Emergency timing (Q-3), 3 runs:** measured across **two instances**: the shared preview backend through its public URL, and a second `uvicorn server:app` on a free local port. The shared backend was not touched.

  | Run | Public instance | Second instance |
  |---|---|---|
  | 1 | 0.943 s | 0.946 s |
  | 2 | 0.986 s | 0.988 s |
  | 3 | 1.005 s | 1.007 s |

  **Worst: 1.007 s** (Must 5 s). Raw data: `emergency-timing.json`. Mechanism: each process re-reads the epoch at most every second.

## `/api/v1/flags` latency (Q-4: Must 150 ms, Plan 40 ms; 200 requests each) [observed]
| Path | p50 | p95 |
|---|---|---|
| Preview, public URL (run inside `emergency_timing`) | 68.0 ms | **79.3 ms** |
| Preview, public URL (second run) | 55.3 ms | 59.8 ms |
| Baseline `GET /api/`, public URL, same minute (edge cost reference) | 72.1 ms | 84.3 ms |
| Local `127.0.0.1:8001/api/v1/flags` | 41.0 ms | 42.2 ms |
| Local `127.0.0.1:8001/api/` (baseline hello) | 41.0 ms | 42.0 ms |
| In-process evaluate + sign | 0.158 ms | 0.165 ms |

- **Verdict:** Must is met. Plan (40 ms) is **not met** over the network.
  - The endpoint adds no measurable time over the baseline hello route. The preview edge costs about 55–85 ms, and localhost has a constant ~41 ms (TCP delayed ACK on keep-alive).
  - Server-side work is 0.17 ms.
