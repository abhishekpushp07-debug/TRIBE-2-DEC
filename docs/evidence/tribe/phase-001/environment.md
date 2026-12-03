# Tribe 1 · Environment (names only)

Rule (REQ-8/9): only variable **names** are recorded here. No values, tokens, hostnames or signed URLs. Values were read only inside commands that replaced them with `<redacted>` before printing.
Labels: **[observed]** seen in this run · **[reported]** from a document or the brief · **[inferred]** concluded.

## 1. `backend/.env` (git-ignored by root `.gitignore` rule `*.env`) [observed]
| Name | Read by | Kind | Label |
|---|---|---|---|
| `MONGO_URL` | `server.py` (required, `os.environ[...]`) | database connection string, **secret**, platform-protected | [observed] · protected per platform brief [reported] |
| `DB_NAME` | `server.py` (required) | config | [observed] |
| `CORS_ORIGINS` | `server.py` (default wildcard in code) | config | [observed] |
| `TIGRIS_ENDPOINT` | `server.py` (has a code default) | object-storage endpoint | [observed] |
| `TIGRIS_ACCESS_KEY_ID` | `server.py` | object-storage credential, **secret** | [observed] |
| `TIGRIS_SECRET_ACCESS_KEY` | `server.py` | object-storage credential, **secret** | [observed] |
| `TIGRIS_BUCKET` | `server.py` | config | [observed] |

## 2. `mobile/.env` (git-ignored) [observed]
| Name | Read by | Kind | Label |
|---|---|---|---|
| `EXPO_PUBLIC_BACKEND_URL` | `app/index.tsx` (logged to console) | public client config, bundled into the app | [observed] |
| `EXPO_PACKAGER_PROXY_URL` | Expo CLI / preview | platform, **do not modify** | [observed] · protected [reported] |
| `EXPO_PACKAGER_HOSTNAME` | Expo CLI / preview | platform, **do not modify** | [observed] · protected [reported] |
| `EXPO_TUNNEL_SUBDOMAIN` | Expo CLI | platform | [observed] |
| `EXPO_USE_FAST_RESOLVER` | Expo CLI / Metro | platform | [observed] |
| `METRO_CACHE_ROOT` | `metro.config.js` / Metro | platform | [observed] |

Expo CLI prints `env: export EXPO_PACKAGER_HOSTNAME EXPO_PACKAGER_PROXY_URL EXPO_PUBLIC_BACKEND_URL EXPO_TUNNEL_SUBDOMAIN EXPO_USE_FAST_RESOLVER METRO_CACHE_ROOT` on every command, which confirms the six names [observed].

## 3. `frontend/.env` (git-ignored) [observed]
| Name | Read by | Kind | Label |
|---|---|---|---|
| `REACT_APP_BACKEND_URL` | `src/App.js` | public client config | [observed] |
| `WDS_SOCKET_PORT` | webpack dev server | dev config | [observed] |
| `ENABLE_HEALTH_CHECK` | `craco.config.js` | dev config | [observed] |

## 4. Names referenced in code but not set in any `.env`
| Name | Where | Label |
|---|---|---|
| `NODE_ENV` | `frontend/craco.config.js` | [observed] |
| `DISABLE_EMERGENT_OVERLAY` | `frontend/craco.config.js` | [observed] |

## 5. Environment labels and runtimes
| Label | Meaning here | Label |
|---|---|---|
| Preview (Local evidence level) | this Kubernetes pod: supervisor runs backend :8001, web :3000, mobile Metro :3001, MongoDB 7.0.48 standalone | [observed] |
| Staging | none exists; needs D-17 | [reported] (`03-emergent-fit.md` §5) |
| Production | Emergent deploy via "Publish"; not inspected in this phase | [reported] |
| Secrets flow | new `.env` keys are copied to the deployment secret store on first deploy and not overwritten later | [reported] (platform brief) · unproven, `unknowns.md` U-08 |

Runtimes: Python 3.11.18 in `/root/.venv`, Node v24.19.0, yarn 1.22.22 (matches `packageManager` in both `package.json`) [observed].

## 6. Database access
- Access path: backend only, through `MONGO_URL` + `DB_NAME` [observed].
- Topology: standalone `mongod` (no replica set) [observed]; databases: `admin`, `config`, `local` and one application database with the single empty collection `status_checks` [observed].
- Access used in this phase: read-only (`server_info`, `hello`, `list_database_names`, `list_collection_names`, `estimated_document_count`) [observed].
