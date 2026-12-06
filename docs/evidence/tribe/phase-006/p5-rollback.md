# Tribe 6 P5 · Disable-and-roll-back rehearsal (CS-203, REQ-14/REQ-15, JRN-8) [observed 2026-12-03 UTC, preview]

**Tool:** `python -m modules.platform_release.rehearsal`. It ran on `main` through the public preview URL. Result: **pass**. Full record: `p5-rehearsal.json`.

| Step | Observed |
|---|---|
| Freeze `T6-DUMMY` (`pockets/T6-DUMMY/freeze.md`) | owns the dummy module and `added_routes.py`; check at the dummy commit gave pass |
| Dummy pocket commit | `0cfc6d7`: guarded GET/POST `/api/v1/release/test/dummy` behind `platform.flag_probe`; served after 0.8 s, off by default (problem 404) |
| Flag on for a fresh campus | GET 200, POST 200, **1** write |
| Flag off | problem 404 after 1.2 s; GET and 5 POSTs gave problem 404 with **0 writes** |
| Forward revert | `ee68a72` `Revert "T6-DUMMY: …"`; the dummy commit is still an ancestor; the route is gone after 1.0 s (plain 404) |
| Saved checks after rollback | harness read-only **0**, break-control **2**, backend suite exit **0**, `freeze check T6` **0**, compatibility against T6-C1 **0**, mobile tests **0** |
| History | no reset, rebase or amend in the `main` reflog |

## REQ-15
- **Never rewritten:** rollback here is a flag-off plus a forward revert commit, and history is never rewritten.
- **No migrations:** there are none to delete. `SCHEMA_REVISION` is r0.
- **Enforced by a test:** `tests/test_rehearsal.py` fails if any release tool calls `git reset`, `rebase`, `filter-branch`, `push`, `update-ref`, `--amend` or `--force`.

## Pocket seam
- **Mount point:** `platform_release/routes.py` includes `dummy_pocket.router` only if that module exists. The dummy pocket's commit adds the module, and the revert removes it.
- **Route declarations:** the revert also removed the pocket's line from `added_routes.py`. The harness read-only run stays 0 on both sides.
