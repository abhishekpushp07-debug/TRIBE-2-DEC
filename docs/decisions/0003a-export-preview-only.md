# 0003a · Export page serves on preview hosts only
- Status: Accepted
- Date: 2026-12-03 (UTC)
- Deciders: builder E1; ruling by the owner through root (Utility U-01c brief)
- Pocket / phase: Utility U-01c
- Supersedes: 0003 **in part**. It replaces only 0003's "What it exposes" scope. Everything else in 0003 stands.

## Context
- 0003 accepted exposing the bundle only on the preview link (reported).
- Root observed that after a production deploy, `GET /api/v1/export/` returned 200 on the production `emergent.host` host and on the owner's custom domain. The zip of 362,883 bytes was served publicly (reported). Builder re-check: both production hosts still answer 200 for the page until a redeploy (observed).
- Header facts were observed through the preview edge, using a temporary echo process on port 8001 (U-01c evidence §2):
  1. The pod receives `Host: <app>.cluster-N.preview.emergentcf.cloud`. This is not the public name.
  2. The edge sets `X-Forwarded-Host: <app>.preview.emergentagent.com` and **overwrites** any client value. Both a spoofed single value and a spoofed list came out as the true host.
  3. Client-sent `Forwarded` and `X-Original-Host` pass through **unchanged**.
  4. On production, the header behaviour is **not observed** yet. It can only be checked after a redeploy (unknown).

## Decision
Both export routes call one guard, `preview_host_allowed()` in `backend/modules/platform_export/router.py`. It serves only when all of the following hold; otherwise the response is a plain 404:
1. No `Forwarded` and no `X-Original-Host` header is present. Those are client-controlled, so their presence counts as ambiguous.
2. There is at most one `Host` and at most one `X-Forwarded-Host`. Each value is lowercased and its port stripped. Empty values, lists, bad ports, trailing dots or anything that is not a plain hostname count as ambiguous and fail.
3. If `X-Forwarded-Host` is present (preferred), it must end with `.preview.emergentagent.com`, with at least one label before that suffix. **And** `Host` must either equal it, or end with `.preview.emergentcf.cloud` (the observed internal preview host). A preview-looking `X-Forwarded-Host` next to a production `Host` is therefore refused. That is the fail-closed answer to spoofing in case the production edge passes client values through.
4. If `X-Forwarded-Host` is absent, `Host` itself must end with `.preview.emergentagent.com`.
5. `localhost` and `127.0.0.1` are allowed only when a test app sets `app.state.export_allow_local_for_tests = True` explicitly. No environment variable can enable this.
6. Only `GET` is served. All other methods on both routes return the same 404, so no 405 can reveal the route.

Every refusal returns exactly the body and content type of an unknown route (`{"detail":"Not Found"}`), with no `Content-Disposition` and no `Cache-Control`.

## Consequences
- **Production:** after the owner redeploys, `*.emergent.host`, the custom domain and any other host get 404. Until then, production keeps serving the old code (reported by root; the owner will be told).
- **Residual leak, not fixed here:** a request to `/api/v1/export` **without** the trailing slash gets the framework's 307 redirect to `/api/v1/export/` on every host. An unknown path gets 404. So the redirect reveals that a route exists there, though never its content, because the target then returns 404. Closing it needs an alias route, which means one more `ADDED_PATHS` line in the harness. That is outside this pocket's boundary, so it is proposed as a follow-up (U-01d).
- **Header trust:** a later change in how the edge sets headers fails closed. If the edge stopped overwriting `X-Forwarded-Host`, or changed the internal `Host` suffix, preview would get 404. That is visible and safe, and production would never get 200.
- **Post-deploy check for the owner/tester:**
  - `GET https://<production-host>/api/v1/export/` → 404.
  - The same request with `X-Forwarded-Host: <app>.preview.emergentagent.com` → 404.
- **Removal:** unchanged from 0003.
