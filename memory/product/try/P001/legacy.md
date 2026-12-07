# P001 · Legacy preservation note (pockets A and B)

The legacy app, Tribes 1–21, is **frozen** as reference.

## The freeze (pocket A, REQ-1001, JRN-1002)

**Tag:** `legacy/tribe-21-final` → `93f0056cf52c4bba76e68f53d9ee2093d22cbd7e` (measured).
```
$ git tag legacy/tribe-21-final HEAD && git rev-parse 'legacy/tribe-21-final^{commit}'
93f0056cf52c4bba76e68f53d9ee2093d22cbd7e
```
- The tag is lightweight and local. "Save to GitHub" pushes it with the branch (inferred; not pushed by us).

**HEAD at tag time:** `93f0056`, "Auto-generated changes", 2026-12-07 13:20:19 UTC.

**Auto-commit history before the tag (measured, `git log --format='%h %ad %s' -8`):**

| Commit | What it holds |
|---|---|
| `93f0056`, `454d493` | Platform auto-commits (`.emergent/` only) |
| `247fa3c` | Auto-commit of E3's memory notes |
| `1878850`, `221f28c` | E3's memory and plan commits |
| `4012d13` | Auto-commit. It also captured the uncommitted Tribe 21 P4c code, as `HANDOVER-T21-P4c.md` describes. P4c is therefore in the tag, but **unreviewed** |
| `2b9a167`, `feac6e9` | The D-110 and D-109 register commits (docs only) |

**Dirty files at tag time (not part of the tag; owned by E3):**
- **modified:** `memory/PRD.md`, `memory/product/{HANDOFF,PASTE-PROMPT,START-HERE,golden-rules,overview}.md`, `memory/product/plan/02-decision-register.md`, `memory/product/skills/INDEX.md`
- **untracked:** `memory/product/DIAMOND-RULES.md`, `memory/product/overview-legacy-2026-12-07.md`, `memory/product/skills/{supabase-postgres-best-practices,test-driven-development,vercel-react-best-practices}/`, `memory/product/sources/`, `memory/product/try/`

**No code was changed:** `git diff legacy/tribe-21-final -- backend frontend mobile` is empty at the end of P001. See the closing check below.

## What runs today (measured 2026-12-07 with `sudo supervisorctl status` and `ss -ltnp`)

| Program | Command (from the platform's `/etc/supervisor/conf.d/supervisord.conf`) | Port |
|---|---|---|
| `backend` | `uvicorn server:app --host 0.0.0.0 --port 8001 --workers 1 --reload` in `/app/backend` | 8001 (preview `/api/*`) |
| `frontend` | `yarn start` in `/app/frontend` (CRA) | 3000 (preview `/`) |
| `mobile` | `yarn expo start --port 3001` in `/app/mobile` | 3001 (Expo preview) |
| `mongodb` | `/usr/bin/mongod --bind_ip_all` | 27017 |

- **Platform-owned ports in use (never take them):** 1111, 8010, 8011, 8012 and 8020.
- **P001 side ports:** 5432 (PostgreSQL, 127.0.0.1), 8002–8009, 8031 (rehearsal only), 7880–7882 (LiveKit dev).

## One-command restore
```
cd /app && git checkout legacy/tribe-21-final -- backend frontend mobile && sudo supervisorctl restart backend frontend mobile
```
- This restores only the three legacy app folders, and leaves the new engine (`apps/`, `packages/`, `db/`) alone.
- **Full rollback of everything,** including the new engine: use the platform's **Rollback** to a checkpoint before P002. Do not use `git reset`.
- **Mongo data:** the restore never touches it. The legacy data lives in `/data/db`, a persistent mount (measured with `mount`). P001 made no writes to it.

## Read-only counts (pocket B, REQ-1004, Q-1002, JRN-1004)

**Script:** `/app/scripts/legacy-counts.py`.
- It is read-only: it uses `find`, `count_documents` and `estimated_document_count` only.
- It prints counts and a 16-character digest, never IDs or values.
- Run it with `cd /app/backend && python /app/scripts/legacy-counts.py`.

**Definitions:**
- **real accounts:** documents in `identity_accounts`;
- **tombstones:** `profile_records` whose `_id` is not a live account (the erasure tombstones);
- **`real_docs_sha256`:** a digest of the real accounts' `identity_accounts` and `identity_identities` documents. If it is equal before and after, 0 real-account documents changed.

**Before** (measured 2026-12-07 21:31 UTC):
```
{"collections_nonempty": 45, "identities": 2, "profile_records_total": 26, "real_accounts": 2, "real_docs_sha256": "6e3b993a38c88c80", "tombstones": 26}
```
**After:** see "Closing check" below.

## Legacy availability (REQ-1002, Q-1001, JRN-1001)

**Script:** `bash /app/scripts/legacy-probe.sh`. It prints status codes and sizes, never the URL.

**Before** (2026-12-07 21:31 UTC):
```
preview /api/openapi.json 200 58572
preview / (CRA via ingress) 200 82216
expo preview / 200 2383
local :8001 /api/openapi.json 200 58572
local :3000 / 200 81102
local :3001 / 200 1269
expo preview web bundle 200 8656016
```

**During:** three samples, at 21:35, 21:44 and 21:49 UTC. Each returned the same 7 lines, all `200` with the same sizes (measured).

**After:** see "Closing check" below.

## Closing check (measured 2026-12-07 21:53 UTC, after pocket W)

- **Counts after** (`evidence/counts-after.json`), identical to before:
  ```
  {"collections_nonempty": 45, "identities": 2, "profile_records_total": 26, "real_accounts": 2, "real_docs_sha256": "6e3b993a38c88c80", "tombstones": 26}
  ```
  Real accounts 2, tombstones 26, and the same digest. **0 real-account documents changed.**
- **Probe after** (`evidence/probe-after.txt`): all 7 lines `200`, with the same sizes as before (`/api/openapi.json` 58,572 B; Expo web bundle 8,656,016 B).
- **Legacy processes were never restarted.** `supervisorctl pid backend frontend mobile mongodb` gave `452 501 541 159` at the start, during the supervisor test and at the end.
- **Code identical** (`evidence/legacy-diff.txt`): `git diff --stat legacy/tribe-21-final -- backend frontend mobile` is empty, and `git status --short -- backend frontend mobile` is empty.
