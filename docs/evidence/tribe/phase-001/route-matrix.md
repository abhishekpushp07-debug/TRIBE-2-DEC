# Tribe 1 · Route and permission matrix

Labels: **[observed]** seen in this run · **[reported]** from a document · **[inferred]** concluded.
Hosts are named by their variable only (`environment.md`), never by value.
Roles: **no authentication or roles exist anywhere** (no auth dependency, middleware or guard in `backend/server.py`, no auth screen in mobile or web) [observed]. Every route below is therefore reachable by the "Public guest" actor (actor 1 of the 13-role matrix); the other 12 roles have no distinct behaviour yet [inferred].

## 1. OpenAPI check (REQ-12)
| Request | Where | HTTP status | Body | Label |
|---|---|---|---|---|
| `GET /api/openapi.json` | backend direct (`localhost:8001`) | **404** | `{"detail":"Not Found"}` | [observed] |
| `GET /api/openapi.json` | public, via `$EXPO_PUBLIC_BACKEND_URL` | **404** | `{"detail":"Not Found"}` (22 bytes, JSON) | [observed] |
| `GET /openapi.json` | backend direct | 200 | OpenAPI 3.1.0, title "FastAPI", version 0.1.0, 3 API operations | [observed] |
| `GET /openapi.json` | public, via `$EXPO_PUBLIC_BACKEND_URL` | 200 but **HTML** | the React web app's `index.html` (86,775 bytes), not the schema, because only `/api/*` is routed to the backend | [observed] |

**Result: `/api/openapi.json` is NOT reachable (404 locally and publicly).** The schema exists only at the backend root path, which the public ingress does not route to the backend. [observed] Not fixed in this phase; it is pocket 1 in `next-pockets.md`.

## 2. Backend routes (`backend/server.py`, 7 routes on `app.routes`)
| Method | Path | Handler | Auth | Local | Public | Label |
|---|---|---|---|---|---|---|
| GET | `/api/` | `root` → `{"message":"Hello World"}` | none | 200 | 200 (JSON, 25 bytes) | [observed] |
| POST | `/api/status` | `create_status_check`, body `{client_name}` → inserts into `status_checks` | none | not called (read-only phase) | not called | [observed] route exists · [inferred] behaviour |
| GET | `/api/status?limit=1..100` | `get_status_checks`, newest first, `_id` excluded | none | 200 `[]` | 200 `[]` | [observed] |
| GET | `/openapi.json` | FastAPI built-in schema | none | 200 | shadowed by web app (HTML) | [observed] |
| GET | `/docs` | FastAPI Swagger UI | none | 200 | shadowed by web app (HTML) | [observed] |
| GET | `/docs/oauth2-redirect` | FastAPI built-in | none | 200 | shadowed by web app (HTML) | [observed] |
| GET | `/redoc` | FastAPI ReDoc | none | 200 | shadowed by web app (HTML) | [observed] |
| GET | `/api/docs`, `/api/v1/` | (do not exist) | — | 404 | 404 | [observed] |

Other backend facts: CORS from `CORS_ORIGINS` (wildcard default in code), startup builds indexes `status_checks.id` (unique) and `status_checks.timestamp_desc` in the background, deprecated `@app.on_event` hooks [observed]. No `/api/v1/...` namespace yet [observed].

## 3. Mobile routes (`mobile/app/`, expo-router, file-based)
| File | URL | Kind | Auth | Status via `$EXPO_PACKAGER_PROXY_URL` | Label |
|---|---|---|---|---|---|
| `app/_layout.tsx` | (wraps all) | Root layout: GestureHandlerRootView → ErrorBoundary → QueryClientProvider → KeyboardProvider → `Stack` (headers hidden). No tabs | none | — | [observed] |
| `app/index.tsx` | `/` | Start screen: full-screen stock image `assets/images/app-image.png` on `#0c0c0c`; logs `EXPO_PUBLIC_BACKEND_URL` to the console; makes no API call | none | 200 (screenshot `mobile-start-screen.jpeg`) | [observed] |
| `app/+html.tsx` | — | Web-only HTML document shell, not a navigable route | — | — | [observed] |
| (built-in) | `/_sitemap` | expo-router sitemap, listed in generated `.expo/types/router.d.ts` | none | 200 | [observed] |
| (built-in) | any unmatched path | expo-router default not-found screen | none | 200 at HTTP level (single-page web output, `web.output = "single"`) | [observed] HTTP · [inferred] screen |

Typed route union observed in `.expo/types/router.d.ts`: `/` and `/_sitemap` only [observed]. Deep-link scheme: `mobile` (`app.json`) [observed].

## 4. Web routes (`frontend/src/App.js`, react-router-dom 7, BrowserRouter)
| Path | Element | Auth | Status | Label |
|---|---|---|---|---|
| `/` | `Home`: stock "Building something incredible" splash; calls `GET {REACT_APP_BACKEND_URL}/api/` on mount | none | 200 (`localhost:3000`) | [observed] |
| `/` (index child) | `Home` again, nested under the `/` route; the parent has no `<Outlet/>`, so the child never renders | none | — | [observed] code · [inferred] render |
| `*` | no catch-all route; the dev server returns `index.html` for every path | none | 200 | [observed] |

Dev-server-only endpoints (craco health plugin `frontend/plugins/health-check/health-endpoints.js`, active because `ENABLE_HEALTH_CHECK` is set): `/health`, `/health/simple`, `/health/ready`, `/health/live`, `/health/errors`, `/health/stats`, all 200 on `localhost:3000` [observed]. They are not part of a production build [inferred].

## 5. Permission map summary
| Surface | Routes | Protected routes | Roles enforced | Label |
|---|---|---|---|---|
| Backend | 3 API + 4 built-in | 0 | none | [observed] |
| Mobile | 1 screen + 2 built-ins | 0 | none | [observed] |
| Web | 1 screen + 6 dev health endpoints | 0 | none | [observed] |
