# D-125: workspace layout ADR (P002 B)

**Decision.** One npm workspace rooted at `/app/package.json` (npm 11, lockfile `package-lock.json`, every version exact):
`apps/api`, `apps/worker`, `packages/{contracts,validators,policy,fixtures}`. `apps/web` is a README placeholder (D-126, web deferred). `apps/shim/server.py` is the canonical shim that `scripts/switch-to-engine.sh` copies over `backend/server.py`. SQL lives in `db/migrations` (`NNNN_name.up.sql` / `.down.sql`), applied by `db/migrate.mjs` under an advisory lock.

**Why.** Shared packages are built once with `tsc -b` (CommonJS + `.d.ts`), so the API, the worker and Metro all consume plain JS. `/app/mobile` is not a workspace member yet; P006 adds it. Metro consumption is proven by `scripts/metro-consumer-check.sh` (a minimal Expo SDK 58 RN/TS app in `/tmp` exports an Android bundle containing `@tribe/validators` and zod: `evidence/metro-consumer.txt`).

**Consequence to watch (V-23).** Workspace dependencies are hoisted to `/app/node_modules`. Legacy `/app/frontend` and `/app/mobile` resolve their own `node_modules` first, and the legacy probe stayed all-200 after install (`evidence/legacy-probe-after.txt`), but a module missing from a legacy folder would now fall back to the engine's copy.

**Exit path.** Switching to pnpm or Yarn workspaces changes only the root manifest and lockfile; packages reference each other by name (`@tribe/*`).
