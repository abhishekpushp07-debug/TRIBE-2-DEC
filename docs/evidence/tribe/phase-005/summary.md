# Tribe 5 · Release registry and server-side feature flags: summary (P5)

Labels: **observed** = this phase's runs, 2026-12-03 (UTC), preview pod. **Reported** = owner or root rulings.

| Pocket | Commit | Evidence |
|---|---|---|
| P0 harness evolution | `18ce8b3` | `p0-harness.md` |
| P1 registry | `9fb3869` | `backend/modules/platform_flags/registry.py`, `tests/test_registry.py` |
| P2 evaluation, guard, signing | `f9eb66e` | `p2-p3-flags.md`, `docs/decisions/0007-server-side-feature-flags.md` |
| P3 changes and emergency off | `95ee6ca` | `p2-p3-flags.md`, `emergency-timing.json` |
| P4 client | `fe94fd6` | `p4-client.md`, `screenshots/t5-tribes-off.jpeg` |

## Quality checks (Q-1..Q-4) [observed]
- **Q-1 · Harness:** `read-only` exits 0; `--self-test-break-control` exits 2. Run files are in `runs/`.
- **Q-2 · Fail-closed:** **0 feature-on results** in 109 server cases and 255 client cases, plus the replayed-copy cases.
- **Q-3 · Emergency off:** 5 runs across two instances; worst 1.073 s (Must 5 s). See `emergency-timing.json`.
- **Q-4 · `/api/v1/flags` p95 on preview:**
  - 62.1 ms over the public URL (latest run, n = 200; earlier runs 59.8–79.3 ms), which meets Must 150 ms.
  - Plan 40 ms is not met over the network.
  - Server work is 0.17 ms; the preview edge alone costs 72–84 ms on the baseline hello route.

**Tests [observed]:**
- **Backend pytest:** 161 passed, three full parallel runs in a row. This excludes the testing agent's untracked file from Tribe 3, which is left out on root's ruling.
- **Mobile `node --test`:** 22/22 passed.
- **Static checks:** `tsc` exits 0 and `eslint` exits 0.
- **Hygiene:** the scan of `/app/docs` is clean.

## Fixes after testing iteration 7 [observed]
- **HIGH, tabs lost in a risk emergency:** an emergency off by risk class `standard` signed all five tabs off, which left the app empty and cached that state.
  - **Fix:** risk-class emergencies no longer apply to `shell.*`. A per-key emergency can still hide one tab on purpose.
- **Store outage:** when the flag store can't be read, `/api/v1/flags` now returns a 503 problem response with no signature, instead of signing an all-off guess. Clients keep their last verified copy or their defaults.
- **Reporting on old app versions:** `safety.reporting` is no longer version-gated, so reporting stays available on old clients (REQ-14).
- **Replayed cached copies:** a cached signed copy older than 7 days, or dated more than 5 minutes in the future, is no longer trusted. The app falls back to defaults.
- **Flaky harness test:** a cross-process lock in `tests/harness/quiet_db.py` is held by the read-only harness run and by the flags tests that write throwaway databases. `test_harness_unchanged` passed 3/3 in full parallel runs.
- **Timing evidence:** `emergency_timing` now does 5 runs (Q-3).
- **Tester's test files:** the two files the tester added, `backend/tests/test_tribe5_flags_api.py` and `backend/tests/tribe5_cli_journeys.py`, are left untracked, outside the boundary. They still assert the old behaviour that reporting is off for old clients.

## Secrets
- **Env names only:**
  - `FLAGS_SIGNING_KEY`: the base64 Ed25519 private seed.
  - `FLAGS_SIGNING_KID`: the key ID.
- **Preview key:** generated once in-pod into `backend/flags_signing.preview.env`, mode 600, `kid = preview-1`.
  - **Not tracked:** `git check-ignore -v` gives `.gitignore:92:*.env	backend/flags_signing.preview.env`, and `git ls-files` lists 0 copies.
  - **No leaks:** a scan of every tracked file and every evidence file finds **0 occurrences** of the private value. The value was compared in-process and never printed.
- **Production [reported, open item]:** the key is `prod-1` at Tribe 98 through the secure secrets card. Until then production serves `signed: false`, and clients keep built-in defaults.

## Boundary (REQ-20)
- **Changed:**
  - `backend/modules/platform_flags/`
  - `backend/tests/harness/` (`added_routes.py`, `checks.py`, `test_added_routes.py`)
  - one import-and-include line in `backend/server.py`
  - `mobile/src/flags/`, `mobile/src/shell/`
  - `docs/evidence/tribe/phase-005/`, `docs/decisions/`
- **Not committed:** the gitignored key file.
- **Untouched:** nothing in `frontend/` and nothing deploy-related.

## Human checks (owner, later)
- On a real device, confirm the client verifies flags on Hermes (BigInt SHA-512 and Ed25519). A first-load verification time below 50 ms is expected but **unverified**.
