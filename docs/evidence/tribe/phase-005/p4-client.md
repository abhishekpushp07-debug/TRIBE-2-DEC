# Tribe 5 · P4 · Client flags

Labels: **observed** = this phase's runs, 2026-12-03 (UTC). **Unverified** = needs a real device.

## Files (`mobile/src/flags/`)
| File | Role |
|---|---|
| `index.ts` | Fetches `GET /api/v1/flags` with `x-tribe-app-version` (`expo-constants`), verifies it, and stores the **signed body** (re-verified on every read) under `tribe.flags.signed.v1` through `@/src/utils/storage`. `useFlags()` exposes the state |
| `verify.ts` | Accepts only `signed: true`, `alg: Ed25519`, a `kid` in the trusted list, a valid signature over the exact payload string, and a payload whose `flags` values are all booleans. Anything else returns `null`, which is the same as a failed fetch |
| `state.ts` | Pure state rules: built-in defaults (the five `shell.*` keys on, everything else off); a verified server copy beats the last verified copy, which beats defaults; a failure never replaces a verified copy |
| `trusted_keys.ts` | The canonical list of trusted public keys: `preview-1` only. `prod-1` is an open item for Tribe 98 (decision 0007) |
| `sha512.ts` | A compact SHA-512 (Hermes has no `crypto.subtle`). Its constants are derived from primes, and the test checks it against Node's crypto |
| `vendor/noble-ed25519.ts` | **Vendored, unmodified** `@noble/ed25519` 3.2.0 `index.ts` (MIT; licence in `vendor/noble-ed25519.LICENSE`) |

**Vendored file SHA-256:** `3822c63aa51364842f0fd4b2b1a42511e94ffe0513af36a4748cd2c04fe1f0e6`. This equals the npm tarball's `index.ts`. No `package.json` change.

**Shell link** (`mobile/src/shell/`): `applyFlags(tabs, flags)` makes each tab require `shell.<id>` on. Both the bar and the rail render only visible entries, so a hidden tab leaves no gap. A deep link to a hidden tab shows the not-available screen.

## Results [observed]
- **Client tests:** `node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"` gives **21/21 passed**.
  - SHA-512 matches Node's.
  - A valid signature verifies.
  - 17 bad bodies are rejected: tampered off→on, tampered on→off, signed by another key, unknown kid, unsigned, wrong algorithm, empty/garbage/truncated signature, non-boolean flag, null flags, non-JSON payload, null/string/array/empty bodies, and a `__proto__` kid.
  - State rules hold.
  - A hidden tab leaves no gap, and its deep link is unavailable.
- **Client fail-closed matrix:** 255 cases (17 bad bodies × 3 cache states × 5 lane features), **0 feature-on results**.
- **Live:** the preview `/api/v1/flags` body verifies with the shipped `preview-1` key. With defaults, the features on are `safety.reporting` and the five `shell.*` keys.
- **Hidden-tab check on the preview** (`screenshots/t5-tribes-off.jpeg`):
  - `cli set shell.tribes --scope environment --match preview --value off` leaves the bar showing `tab-home, tab-colleges, tab-connections, tab-create`, with no gap.
  - `/tribes` shows `not-available-screen`.
  - The signed body is cached under `tribe.flags.signed.v1`.
  - The rule was then set back on; both changes are in `flags_audit`.
- **Static checks:** `tsc --noEmit` exits 0; `eslint app src` exits 0.
