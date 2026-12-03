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
- **Q-2 · Fail-closed:** **0 feature-on results** in 109 server cases and 255 client cases.
- **Q-3 · Emergency off:** worst 1.007 s across two instances (Must 5 s).
- **Q-4 · `/api/v1/flags` p95 on preview:**
  - 59.8–79.3 ms over the public URL, which meets Must 150 ms.
  - Plan 40 ms is not met over the network.
  - Server work is 0.17 ms; the preview edge alone costs 72–84 ms on the baseline hello route.

**Tests [observed]:**
- **Backend pytest:** 159 passed. This excludes the testing agent's untracked file from Tribe 3, which is left out on root's ruling.
- **Mobile `node --test`:** 21/21 passed.
- **Static checks:** `tsc` exits 0 and `eslint` exits 0.
- **Hygiene:** the scan of `/app/docs` is clean.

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
