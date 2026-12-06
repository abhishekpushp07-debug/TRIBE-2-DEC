# Tribe 1 · Baseline

Phase: Tribe 1 (baseline and inventory). Run date (UTC): 2026-12-03, inventory started 07:15:50Z.
Labels: **[observed]** = seen in this run by a command or file read · **[reported]** = stated by a document or the brief, not re-proved · **[inferred]** = concluded from observed facts.
Owner rules: `memory/product/golden-rules.md`. Decision register: `memory/product/plan/02-decision-register.md` (D-01 … D-25, all still open for this phase) [observed].

## 1. Exact commit
| Fact | Value | Label |
|---|---|---|
| Repository | `/app` | [observed] |
| Branch | `main` (only branch, no remotes listed by `git branch -a`) | [observed] |
| Baseline commit (HEAD at start) | `e1070db4033e022421c53b749b2ec36c1aa49338` "Auto-generated changes", 2026-12-03 07:14:02 +0000 | [observed] |
| Full history | `e1070db` Auto-generated changes · `26c063b` Auto-generated changes · `46c17d0` Workspace baseline · `f41bd00` Initial commit | [observed] |
| App folders changed since `46c17d0` | none: `git diff --stat 46c17d0 HEAD -- mobile frontend backend` is empty. The two later commits only touched `memory/`, `.emergent/emergent.yml`, `.gitconfig`, `.gitignore` | [observed] |

## 2. `git status` at start (verbatim)
```
On branch main
Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
	modified:   memory/product/golden-rules.md

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	.emergent/cron/
	frontend/yarn.lock
	mobile/yarn.lock

no changes added to commit (use "git add" and/or "git commit -a")
```
[observed]

## 3. Preserved local changes (not modified, not staged, not committed by this phase)
| Path | State | What it is | Label |
|---|---|---|---|
| `mobile/yarn.lock` | untracked, 294,354 bytes, mtime 2025-11-25 | Mobile lockfile | [observed] |
| `frontend/yarn.lock` | untracked, 539,494 bytes, mtime 2025-11-25 | Web lockfile | [observed] |
| `memory/product/golden-rules.md` | modified, +3 lines (adds rule 6 "World-class bar") | Owner rules, not application code | [observed] |
| `.emergent/cron/` (5 files) | untracked | Platform cron/webhook scripts, run by supervisor `webhook-crond` | [observed] |

## 4. No-change proof (REQ-1, Q-1)
- A SHA-256 manifest of every non-dependency file under `mobile/`, `frontend/`, `backend/` (107 files, including the untracked lockfiles and the git-ignored `.env` files; excluding `node_modules/`, `.metro-cache/`, `__pycache__/`, `.expo/`) was taken before any command ran and again after all commands. The two manifests are identical. [observed]
- `git diff --stat e1070db -- mobile frontend backend` prints nothing (exit 0). [observed]
- Tool caches that are git-ignored and not application source were written by the read-only commands and by the already-running dev servers: `mobile/.expo/cache/eslint/` (by `expo lint`), `mobile/.expo/web/cache/` (by `expo export`), `mobile/.metro-cache/`, `frontend/node_modules/.cache/`. Build outputs were redirected to `/tmp`. See `commands.md` §4. [observed]

## 5. Workspace shape
| Area | Facts | Label |
|---|---|---|
| Mobile `/app/mobile` | Expo starter: `expo` 58.0.17, `expo-router` 58.0.25, `react` 19.3.0, `react-native` 0.88.0, `react-native-reanimated` 4.7.1, `@tanstack/react-query` 5.102.8, TypeScript 6.0.3, yarn 1.22.22. 3 files in `app/` (`_layout.tsx`, `index.tsx`, `+html.tsx`), 7 files in `src/`, 2 in `constants/testIds/`. App name `mobile`, scheme `mobile`, typed routes on. iOS bundle id and Android package both `com.emergent.tribecampus.iqrp7l` | [observed] |
| Web `/app/frontend` | CRA 5 + craco 7, React ^19, react-router-dom ^7.5.1, Tailwind 3, 46 shadcn/ui components. 60 tracked files (52 under `src/`) | [observed] |
| Backend `/app/backend` | FastAPI 0.110.1 / Starlette 0.37.2 / uvicorn 0.25.0 / motor 3.7.1 / pymongo 4.18.2 / pydantic 2.14.4, Python 3.11.18. Single file `server.py` (127 lines), `pytest.ini`, `requirements.txt`. No `tests/` and no `modules/` folder | [observed] |
| Database | MongoDB 7.0.48, **standalone** (the `hello` reply has no `setName`, so no replica set). One application database with one collection `status_checks` holding 0 documents | [observed] |
| Object storage plumbing | `server.py` builds a boto3 S3 client from `TIGRIS_*` variables and a bucket name; no route uses it | [observed] |
| Processes | supervisor: `backend` (uvicorn :8001 `--reload`), `frontend` (`yarn start`, :3000), `mobile` (`yarn expo start --port 3001`), `mongodb`, `mcp-server`, `nginx-code-proxy`, `webhook-crond` all RUNNING; `code-server` STOPPED | [observed] |
| Ingress | `/api/*` on the backend URL reaches the backend; every other path on that host is answered by the React web dev server (HTML) | [observed] |
| Node | v24.19.0 | [observed] |

## 6. Tribe feature code
Searched `mobile/app`, `mobile/src`, `mobile/constants`, `backend/server.py`, `frontend/src` (excluding the stock `components/ui/`) for: tabs, college, tribe, post, feed, confession, connection, dating, file/upload, drive, media/image/video, live/stream, game, aitools. The only hits are template code: HTTP `POST`, the MongoDB connection comment, the generic upload helper `mobile/src/utils/upload.ts`, the stock splash image and the storage wrapper. The word "tribe" appears only in the app identifiers in `mobile/app.json`. [observed]

**Greenfield: prior app contracts absent** [inferred from the search above and from `03-emergent-fit.md` §1, which reported the same]

## 7. Synthetic flow
The only existing flow is `POST/GET /api/status`. `GET /api/status` was called (200, empty list). `POST` was **not** called, to keep this phase read-only on the database. [observed] The write path is therefore unproven; see `unknowns.md` U-16.

## 8. Baseline failures found (kept, not fixed)
| Command | Exit | Label |
|---|---|---|
| `npx tsc --noEmit` (mobile) | 2: 3 errors, all in `src/theme.ts` lines 117–118 (`StyleSheet.NamedStyles` missing from RN 0.88 types) | [observed] |
| `npx expo-doctor` (mobile) | 1: 19 packages out of date compared with the installed SDK's expectations | [observed] |
| `pytest` (backend) | 5: no tests collected | [observed] |
| `pytest tests` (repo root) | 4: `/app/tests` does not exist | [observed] |
| `yarn test` (web, CI mode) | 1: no tests found | [observed] |
| `flake8 server.py` | 1: 12 style findings (5 × E302, 7 × E501) | [observed] |
| `mypy server.py` | 1: 2 errors (boto3 stubs missing, untyped `client`) | [observed] |
| `GET /api/openapi.json` | 404 | [observed] |

Details and outputs: `commands.md`. Routes: `route-matrix.md`. Environment names: `environment.md`.

## 9. Evidence files in this folder
`baseline.md`, `route-matrix.md`, `commands.md`, `environment.md`, `concept-map.md`, `next-pockets.md`, `unknowns.md`, `mobile-start-screen.jpeg` (390×844 viewport, mobile web preview `/`, captured 2026-12-03 ≈07:17Z; shows the stock Emergent splash "Start building apps on emergent") [observed].
