# Tribe 6 P0 · Carry-over fixes [observed 2026-12-03 UTC, preview pod]

## REQ-1 · Safety and reporting are never flag-guarded (AR DR SF40)
- **Registry:**
  - There is a new risk class, `safety`, and `safety.reporting` is its only member.
  - A safety-class entry must be the always-on, emergency-exempt safety audience, otherwise the registry refuses import.
  - `REGISTRY_VERSION` is now 2.
- **Guard:** `require_flag(<safety key>)` raises `RegistryError` when the route is defined, so a guarded safety route cannot even be mounted.
  - Covered by `test_require_flag_refuses_every_safety_class_key`.
  - `test_no_mounted_route_depends_on_a_safety_key` walks every route of `server.app`.
- **Route:** `/api/v1/flags/test/safety` has no flag dependency and makes no store read.
- **Command-line tool:** refuses `set` and `emergency-off` for the safety class, by key or by `--risk safety`.
- **JRN-1, as unit tests through the router:**
  - With an emergency on every risk class, plus a raw `key:safety.reporting` emergency, the guarded route returns 404 and the safety route returns 200.
  - During a flag-store outage, the guarded route returns 404, `/flags` returns 503 and the safety route returns 200.

## REQ-2 · Probe token test under the harness database lock
- The `db` fixture in `modules/platform_probe/tests/test_p0_tokens.py` holds `tests/harness/quiet_db.quiet_db()` while it writes and drops its throwaway database.

## REQ-3 · Tester files
- `backend/tests/test_tribe5_flags_api.py` is folded into the suite: 20 public-API checks, with reporting on as REQ-1 requires.
- `backend/tests/test_tribe3_probe_journeys.py` is folded in too: 19 checks.
  - Its throwaway databases are now under the lock.
  - Its schema check now expects the baseline plus the declared in-schema routes, the rule since Tribe 5 P0.
- `backend/tests/tribe5_cli_journeys.py` is deleted. It was a 2.5-minute script that duplicated `modules/platform_flags/tests/test_changes.py` and the emergency-timing tool.
- No untracked test files remain.

## Q-4 · Flakiness
- 10 full-suite runs in a row, each one parallel (`-n 2 --dist loadscope`): **205 passed every time, 0 random read-only failures**. See `p0-flake10.txt`.
