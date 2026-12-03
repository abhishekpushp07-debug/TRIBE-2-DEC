# Tribe 5 · P0 · Harness evolution

Labels: **observed** = this pocket's run, 2026-12-03 (UTC).

**The new rule (REQ-1):**
- Baseline route/method pairs, baseline OpenAPI path items and baseline component schemas stay **byte-identical**. They are compared as canonical JSON with sorted keys against baseline `e1070db`.
- Every added route is declared **once** in `backend/tests/harness/added_routes.py`, with its methods, its schema presence and its reference.

**Changes in `checks.py`:**
- The hard-coded `ADDED_PATHS` set is gone.
- The export (U-01, U-01d) and probe (Tribe 3) declarations moved into `added_routes.py`: 8 routes.
- **`api.baseline_route_table_preserved`** fails, naming the route, when:
  - a route is undeclared
  - a declared route is missing
  - a declaration appears twice
- **`api.baseline_schema_unchanged`** fails when a baseline path or component changes, or when schema paths differ from the routes declared `in_schema=True`.
- **Schema rule from here on:** product APIs go in the schema; owner utilities and probes stay `include_in_schema=False`.

**Tests [observed]:** `tests/harness/test_added_routes.py` has 6 tests, all passing:
- the current app passes
- an undeclared `/api/v1/sneaky` fails, by name, in both checks
- a declared-but-missing `/api/v1/ghost` fails by name
- a duplicate declaration fails
- every declaration has a reference

**Runs [observed]:**
- Harness `read-only`: exit 0.
- `--self-test-break-control`: exit 2.
- Full backend pytest, excluding the tester's untracked file: passes.
