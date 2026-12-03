# Tribe 1 · The three next pockets (REQ-13, REQ-14)

Each one is non-destructive: additive, flag-free or removable, with no existing response shape changed and no record written outside its own scope. Each one is a separate commit with its own rollback.
Labels: **[observed]** · **[reported]** · **[inferred]**.

## Pocket 1: Expose OpenAPI at /api/openapi.json
- **Why first:** `/api/openapi.json` returns 404 locally and publicly; the schema is only served at the backend root `/openapi.json`, and the public ingress gives that path to the web app (`route-matrix.md` §1) [observed]. REQ-13 requires this to be the first pocket [reported]. Every later pocket's contract-parity check depends on it (Tribe 12, CS-161) [reported].
- **File boundary:** `backend/server.py`, one line only: the `FastAPI(...)` constructor gets `openapi_url="/api/openapi.json"` (and, optionally, `docs_url="/api/docs"`, `redoc_url=None`). No other file. New evidence in `docs/evidence/tribe/pockets/<id>/`.
- **Why it is safe:**
  - No API response shape changes. `/api/` and `/api/status` stay byte-identical [inferred].
  - Publicly, the old `/openapi.json` and `/docs` already return the web app's HTML, so nothing outside the pod loses anything [observed].
  - The only visible change is that `localhost:8001/openapi.json` moves to `localhost:8001/api/openapi.json`. Nothing in the repo calls the old path (searched, no reference) [observed].
  - Rollback: revert one commit.
- **Ruling needed first:** `server.py` is the shared bootstrap file, so golden rule "shared contracts" applies. Proposed reason: OpenAPI publication. Impacted pockets: none (none exist yet) [inferred].
- **Exit proof:** `GET $EXPO_PUBLIC_BACKEND_URL/api/openapi.json` → 200 `application/json` listing exactly the 3 existing operations. `GET /api/` and `GET /api/status` still return the same bodies.

## Pocket 2: Evidence harness skeleton (Tribe 2, first slice)
- **Why second:** every command that should prove behaviour today has nothing to run. Backend `pytest` exits 5 (no tests), web `yarn test` exits 1 (no tests), and `/app/tests` does not exist [observed]. Tribe 2 must build the harness before any feature [reported].
- **File boundary:** new folders only: `backend/tests/harness/` (pytest files + `conftest.py`) and `backend/modules/platform_evidence/` (fixture generator: `CAMPUS_A`, `CAMPUS_B`, similar-name trap, 12 Tribe IDs, 13-role actor matrix, run ID, UTC time, JSON output). Output goes to `docs/evidence/`. `pytest.ini` is **not** edited; its `-n 2 --dist loadscope` is respected [observed constraint].
- **Why it is safe:**
  - Nothing is imported by `server.py`, and no route is mounted. The running app is unchanged [inferred].
  - Read-only profile by default. The synthetic-write profile uses a separate, prefixed database or collection that is dropped at teardown, never `status_checks`.
  - Includes the required control test with one wrong assertion that must fail, removed afterwards [reported].
  - Rollback: delete the two new folders (one commit).
- **Exit proof:** `pytest` from `backend/` exits 0 with ≥1 test. The control failure is detected once. Fixtures are reproducible by seed. The redaction scan finds 0 secrets in output.

## Pocket 3: Runtime capability probe, database slice (Tribe 3, first slice)
- **Why third:** MongoDB is a **standalone** 7.0.48 server with no replica set [observed], so multi-document transactions are probably unavailable [inferred]. Decision D-01 (MongoDB vs owner-managed PostgreSQL) and Tribe 13's outbox both depend on this answer [reported].
- **File boundary:** new folder only: `backend/modules/platform_probe/` (standalone script + its tests). It is not mounted on `server.py`. Results go to `docs/decisions/` (capability matrix) and `docs/evidence/`.
- **Why it is safe:**
  - It writes only to a probe-named throwaway database that it creates and drops. It never writes to the application database [inferred by design].
  - Probes: transaction commit/rollback, unique index duplicate race, partial unique index (`partialFilterExpression`), conditional `findOneAndUpdate`.
  - No route, dependency or config change.
  - The module is removable by design (`10-roadmap` Tribe 3 "Owns") [reported]. Rollback: delete the folder.
- **Exit proof:** a matrix row per probe marked Observed, Blocked or Unknown, with the command and exit code. If transactions are Blocked, it is flagged for the owner as D-01 input.

Not chosen as a first pocket (needs an owner ruling, not safe as "first"): fixing the mobile `tsc` error in `src/theme.ts` (a shared contract, owned by Tribe 4) and upgrading the 19 out-of-date Expo packages (a dependency upgrade, see `unknowns.md`) [inferred].
