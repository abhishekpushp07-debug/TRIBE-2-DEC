# Tribe 1 · Commands and exit codes (REQ-5, REQ-6)

All commands ran on 2026-12-03 (UTC), working tree at baseline `e1070db` on `main`. Labels: every row is **[observed]** unless marked.
Rule: a failing command is kept and marked **baseline failure**. It is never hidden or fixed in this phase.
Outputs are quoted as short tails. Hostnames and URLs are replaced by `<url>`. Full logs were kept in the pod's `/tmp` only (not evidence).

Side-effect guards used so that no application file changed:
- `PYTHONDONTWRITEBYTECODE=1`
- `pytest -p no:cacheprovider`
- `mypy --cache-dir=/dev/null`
- `expo export --output-dir /tmp/...`
- `BUILD_PATH=/tmp/...` for the web build
- no `POST` calls to the backend

## 1. Inventory and git commands
| # | Command (cwd) | Exit | Result |
|---|---|---|---|
| G1 | `git status` (`/app`) | 0 | see `baseline.md` §2 |
| G2 | `git log --format='%H %ad %s' --all` | 0 | 4 commits, `main` only |
| G3 | `git diff --stat 46c17d0 HEAD -- mobile frontend backend` | 0 | empty (no app change since the workspace baseline) |
| G4 | `sha256sum` manifest of 107 app files, before and after all commands, then `diff` | 0 | identical |
| G5 | `git diff --stat e1070db -- mobile frontend backend` (after all commands) | 0 | empty |
| G6 | `supervisorctl status` | 0 | backend, frontend, mobile, mongodb, mcp-server, nginx-code-proxy, webhook-crond RUNNING; code-server STOPPED |

## 2. Start commands (already running under supervisor; not started a second time, to avoid port clashes)
| # | Command (from `/etc/supervisor/conf.d/supervisord.conf`) | Check | Exit / status |
|---|---|---|---|
| S1 | `uvicorn server:app --host 0.0.0.0 --port 8001 --workers 1 --reload` (`/app/backend`) | `curl localhost:8001/api/` | 0 · HTTP 200 |
| S2 | `yarn start` → `craco start` (`/app/frontend`, :3000) | `curl localhost:3000/` | 0 · HTTP 200 |
| S3 | `yarn expo start --port 3001` (`/app/mobile`) | `curl localhost:3001/` and `curl $EXPO_PACKAGER_PROXY_URL/` | 0 · HTTP 200 / 200 |
| S4 | `mongod --bind_ip_all` | `server_info()` + `hello` (read-only) | 0 · version 7.0.48, standalone |
| S5 | `curl localhost:8001/api/openapi.json` and `curl $EXPO_PUBLIC_BACKEND_URL/api/openapi.json` | HTTP status | 0 · **404 / 404**. Recorded as a finding in `route-matrix.md`; not a command failure |

## 3. Build, lint and test commands
| # | Command (cwd) | Exit | Verdict | Output tail |
|---|---|---|---|---|
| B1 | `python -c "import ast; ast.parse(open('server.py').read())"` (`backend`) | 0 | pass | `ast ok` |
| B2 | `python -c 'import server; print(len(server.app.routes))'` (`backend`) | 0 | pass | `import ok 7` |
| B3 | `pytest -p no:cacheprovider` (`backend`, uses `pytest.ini`: `-n 2 --dist loadscope`) | **5** | **baseline failure** | `2 workers [0 items]` · `no tests ran in 0.46s` (plus a pytest-asyncio deprecation warning about `asyncio_default_fixture_loop_scope`) |
| B4 | `pytest -p no:cacheprovider tests` (`/app`) | **4** | **baseline failure** | `ERROR: file or directory not found: tests` |
| B5 | `flake8 server.py` (`backend`) | **1** | **baseline failure** | 12 findings: 5 × E302 (lines 67, 76, 88, 118, 122), 7 × E501 (e.g. 91, 120, 124) |
| B6 | `mypy --no-incremental --cache-dir=/dev/null server.py` (`backend`) | **1** | **baseline failure** | `server.py:15: error: Skipping analyzing "boto3" ... [import-untyped]` · `server.py:22: error: Need type annotation for "client" [var-annotated]` · `Found 2 errors in 1 file` |
| M1 | `yarn lint` → `expo lint` → `eslint src app --cache` (`mobile`) | 0 | pass | `Done in 3.76s.` |
| M2 | `npx tsc --noEmit` (`mobile`) | **2** | **baseline failure** | 3 × `src/theme.ts(117,49 / 117,77 / 118,52): error TS2694: Namespace '.../StyleSheet/StyleSheetExports' has no exported member 'NamedStyles'.` |
| M3 | `npx expo export --platform web --output-dir /tmp/t1/mobile-dist` (`mobile`) | 0 | pass | `Web Bundled 14437ms node_modules/expo-router/entry.js (1393 modules)` · 3 web bundles (`_layout` 1.2 MB, `entry` 1.1 MB, `index` 890 B), 19 assets · `Exported: /tmp/t1/mobile-dist` |
| M4 | `npx expo-doctor` (`mobile`) | **1** | **baseline failure** | `19/20 checks passed. 1 checks failed.` · `✖ Check that packages match versions required by installed Expo SDK` · minor: `expo ~58.1.1 / 58.0.17`, `expo-web-browser ~58.1.0 / 58.0.6`, `react-native-safe-area-context ~5.11.1 / 5.10.1`; plus 16 patch mismatches incl. `expo-router ~58.0.34 / 58.0.25`, `react-native 0.88.1 / 0.88.0` · `19 packages out of date.` |
| W1 | `BUILD_PATH=/tmp/t1/frontend-build GENERATE_SOURCEMAP=false yarn build` → `craco build` (`frontend`) | 0 | pass | `Compiled successfully.` · `Done in 6.70s.` (one Node `DEP0176 fs.F_OK` deprecation warning) |
| W2 | `CI=true yarn test --watchAll=false` → `craco test` (`frontend`) | **1** | **baseline failure** | `No tests found, exiting with code 1` · `50 files checked.` · `testMatch: ... - 0 matches` |

Not run, by design: any `yarn install` / `expo install` / `pip install` (no installs allowed), `yarn reset-project` (destructive), `yarn android|ios` (no device), `POST /api/status` (database write).

## 4. Side effects observed (none on application source)
The commands above, and the dev servers that were already running, wrote only to these git-ignored tool caches. None of them is application source and none is in the hash manifest:
- `mobile/.expo/cache/eslint/` (M1 runs eslint with `--cache`)
- `mobile/.expo/web/cache/production/images/favicon/` (M3)
- `mobile/.metro-cache/` (M3 and the running Metro server)
- `frontend/node_modules/.cache/` (W1 and the running dev server)

They were left in place, because deleting files under the app folders would itself be a change.

## 5. Mobile preview screenshot (REQ-16)
| # | Command | Exit | Result |
|---|---|---|---|
| P1 | Playwright, viewport 390×844, open `$EXPO_PACKAGER_PROXY_URL/`, wait until `#root` paints, wait 3 s, screenshot | 0 | `mobile-start-screen.jpeg`. Page title `mobile`, 1 image loaded (336×729). The only console line was the app's own log of the backend URL (value not recorded) |

## 6. Secret scan of this folder (REQ-9, Q-2)
Command, run from `/app` after all evidence files were written. It is a Python script kept in the pod's `/tmp`; its logic is reproduced here:
1. Take every value in `backend/.env`, `mobile/.env` and `frontend/.env` with length ≥ 6, and search every text file in `docs/evidence/tribe/phase-001/` for it literally.
2. Pattern scan, using these patterns:
   - `https?://`
   - `mongodb(\+srv)?://`
   - `AKIA[0-9A-Z]{16}`
   - `(?i)(secret|token|password|api[_-]?key)\s*[:=]\s*\S{8,}`
   - `eyJ[A-Za-z0-9_-]{10,}\.` (JWT)
   - `[?&](X-Amz-Signature|Signature|sig|token)=` (signed URLs)
   - any `[A-Za-z0-9+/_-]{32,}` run that is either hex, or mixed-case with digits and no `/` (this filters out file paths and identifiers), unless it is a commit hash in this repository (checked with `git cat-file -e`)
3. Look at the screenshot by eye.

If the result is not 0, the phase check fails with "evidence contains a secret".

| # | Command | Exit | Result |
|---|---|---|---|
| X1 | Control: put one throwaway file with a fake AWS-style key and a fake 32-character token in the folder, then run the scan | 1 (expected) | `hits=2`. Both fakes were caught; the control file was then deleted |
| X2 | Real scan of the 7 evidence `.md` files | 0 | `files_scanned=7 env_values_checked=10 hits=0` |
| X3 | Screenshot reviewed by eye | — | stock splash only; no text, URL or token visible |

**Secret scan result: 0.**
