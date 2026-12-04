# T12-R1 · CORS expose headers: results

## Change
- `server.py` (the one `CORSMiddleware`) gains `expose_headers=["Retry-After", "Idempotent-Replayed", "Deprecation", "Sunset"]`.
- Origins (`platform_config.origins`), credentials, methods and allowed headers are unchanged.
- Affected: cross-origin browser clients (the Expo web build). Native apps and the same-origin web app read these headers already.

## Results
| Check | Result |
|---|---|
| `tests/test_req29_cors.py` + `tests/test_t8c2_one_404.py` + identity suites (Tribe 8) | **69 passed** |
| Middleware kwargs | `expose_headers` is exactly the 4; `allow_methods` and `allow_headers` are still `["*"]`; credentials true; no wildcard origin |
| Live preview, allowed origins (Expo web origin, backend host) | `Access-Control-Allow-Origin` = the origin, credentials true, and `Access-Control-Expose-Headers` lists all 4 |
| Live preview, foreign origins (an `evil.example.invalid` origin, and `null`) | **no `Access-Control-Allow-Origin`**, so the browser gives the response to no script. Starlette still writes the expose list on every response, which is harmless without an allow-origin header |
