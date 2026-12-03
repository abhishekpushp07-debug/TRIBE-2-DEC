# 0007 · Server-side feature flags: one registry, fail-closed evaluation, Ed25519-signed /flags
- Status: Accepted
- Date: 2026-12-03 (UTC)
- Deciders: builder E1; rulings by the owner through root (Tribe 5 brief; signing and key rulings)
- Pocket / phase: Tribe 5 P0–P5

## Context
- **Server enforcement:** every later feature must be switchable at the server, by environment, campus, app version or account, with an audit trail and an emergency off.
- **Signed client copy:** clients cache flags, so the cached copy must be verifiable.
- **Why HMAC was rejected:** an HMAC would put the signing secret inside every app.

## Decision
1. **Registry:** `backend/modules/platform_flags/registry.py` is the one canonical registry, with keys in lowercase `lane.feature`.
   - It validates itself on import: a duplicate key, an unknown prerequisite, a cycle, or a lane that defaults on refuses startup.
2. **Evaluation order:** `evaluate.py` is pure.
   - Order: emergency off (unless the entry is `emergency_exempt`, which only `safety.reporting` is), then expired overrides ignored, then account, then campus, then app version, then environment, then default.
   - Forced off: unknown keys, non-shell features for clients below `MIN_APP_VERSION` or with no valid version, and any feature whose prerequisite is off.
   - Any exception means off.
   - Risk-class emergencies never apply to the `shell.*` tabs (only a per-key emergency hides a tab), and `safety.reporting` is never version-gated.
   - If the store is unreadable, `/api/v1/flags` returns a 503 problem response and never a signed guess.
   - Clients reject a cached copy older than 7 days.
3. **Guard:** `require_flag(key)` is a FastAPI dependency on routers built with `FlagRoute`.
   - When the flag is off, the dependency ends the request with a 404 in the RFC 9457 problem shape, before the handler. No feature data is read or written.
   - If the flags store is unreachable, the result is off.
4. **Propagation:** each process re-reads `flags_meta.epoch` at most every 1 s, and reloads rules and emergencies when the epoch moved (and every 5 s regardless). Every change bumps the epoch, so a change reaches all workers and instances within about 1 s.
5. **Signing:** `/api/v1/flags` returns `{signed, alg: "Ed25519", kid, payload, signature}`.
   - **Payload:** the exact signed JSON string.
   - **Private key:** `FLAGS_SIGNING_KEY` from the environment, else the gitignored `backend/flags_signing.preview.env` (mode 0600). Its `kid` comes from `FLAGS_SIGNING_KID`.
   - **No key:** the payload is served with `signed: false`, and clients treat that exactly like a failed fetch.
   - **Client keys:** clients verify against a canonical list of trusted public keys in `mobile/src/flags/trusted_keys.ts`, so keys can rotate.
6. **Schema:** `/api/v1/flags` is a product API and is in the OpenAPI schema. The guarded test routes are `include_in_schema=False`. All are declared in `backend/tests/harness/added_routes.py`.
7. **Changes:** changes go only through the command-line tool (`python -m modules.platform_flags.cli`). Every change appends an audit entry, and temporary overrides must expire within 30 days. There is no admin web route until accounts exist (Tribe 8).

## Known limits
- **Campus is client-asserted** (`X-Tribe-Campus`) until accounts bind a verified campus (Tribe 8). A campus-scoped rule is not access control until then.
- **The account context is always empty** until Tribe 8.
- **The signature proves where the flags came from, not that the client honours them.** The server guards remain the enforcement.

## Open item
- **Production signing key:** `kid = "prod-1"`, to be created at the release phase (Tribe 98 approval sheet).
  - The private key goes through the platform's secure secrets card as `FLAGS_SIGNING_KEY` (plus `FLAGS_SIGNING_KID=prod-1`).
  - Its public key is added to `trusted_keys.ts`.
- **Until then:** production serves `signed: false`, so clients stay on their built-in defaults (the five tabs on, every lane off), and the server guards enforce regardless.

## Amendment · REQ-27 (Tribe 8, 2026-12-03)
- **The preview key file:** `backend/flags_signing.preview.env` is loaded only when the backend is positively identified as preview, by `platform_flags.guard.environment()`. It is never loaded when the environment is production or unknown.
  - **Why:** the T8-C1 production deploy copied the gitignored file, and production signed with `preview-1`.
- **Client trust:** only dev/preview builds (`__DEV__`, or a `.preview.` backend URL) trust `preview-1`. Production builds trust no key until `prod-1` exists, so they run on built-in defaults.
