# Tribe 19 · P1 handover (CS-133): a map for the next instance

H1 is committed (see `H1/results.md`). P1 has not been started. This is a map of the verified entry points, so P1
can be built without reading the whole tree. Per D-66, read only what you touch.

## Read first (the brief's order)
1. `memory/product/phase19/requirement.md` (about 15 KB)
2. `memory/product/phase19/journeys.md` (7 KB)
3. `memory/product/plan/02-decision-register.md`: D-72, D-11, D-16 and D-63. Grep for them; don't read the whole
   file.
4. `memory/product/plan/tribe/pockets/tribe-019.md` (8 KB)
5. `backend/TESTING.md`

## Backend entry points (verified at H1)
- **The report hook to replace:** `backend/modules/relationships/moderation.py`.
  - It has `can_report(viewer, subject) -> bool`, which returns true for any non-self pair (T18 P1, REQ-104).
  - It has no in-module callers. Grep `can_report` before changing it.
  - Keep the import path working, for example by delegating to `modules.safety`.
- **The flag:** `backend/modules/platform_flags/registry.py:60` registers `safety.reporting` (risk `safety`,
  audience `safety`, `default=True`, `emergency_exempt=True`). Keep it exactly as it is.
  `anonymous_campus.*` lists it as a prerequisite (line 73).
- **Budget classes:** `backend/modules/platform_api/budgets.py`.
  - `CLASSES` is at line 31 and holds `priority`, `protected`, the uploads class and the media-read class. Each
    class has its own pool, which is the reserved pool. Add `"safety": Budget(...)` there.
  - Routes register with `budgets.register(router.prefix, "<class>")` (line 71). See the end of
    `identity/deletion_routes.py` for the pattern.
  - Grep the tests for `CLASSES` key lists: they are pinned, and the T11 budget tests and e1 checks count classes.
- **Event registry:** `backend/modules/platform_contracts/registry.py` has `REGISTRY[...] = EventContract(...)`
  near lines 88–103. `policy.relationship_changed` (line 101) is the closest model: `ids_only`, 90-day retention,
  `_IDENTITY_FIELDS`, and no `consumers`.
  - A contract with no consumers means `with_event` writes no `todo`. That is the "todo omission rule": no false
    pending or outbox alarm.
  - Check it with `ops status` `outbox_open`, and with `tests/test_t13_*` alarms after a report.
  - Then `python -m modules.platform_contracts.gate check` must give `[]`.
  - Update the snapshot through the existing tooling: look at the gate module's `snapshot` or `write` subcommand.
    The diff should add exactly `moderation.report_received`.
- **Producer:** `backend/modules/platform_events/producer.py` `with_event(d, update, type, entity_id, rev_field)`
  builds the update pipeline that appends to `pending_events`. Use it on the report document's own write (see
  `relationships/store.py:52`).
- **Owner module and collection rules:**
  - The contract gate's `direct_access` rule maps collections to their owning module. A new `safety_reports`
    collection must be declared in `modules/safety/migrations.py` `COLLECTIONS`, modelled on
    `modules/profile/migrations.py`.
  - The relay reads every collection with `pending_events`, so `platform_events->safety_reports` needs an entry in
    `docs/contracts/direct_access_allowlist.json` (the same as T18 `relationships_blocks` and `identity_deletions`).
    The gate reports it if it's missing.
  - The ledger count is pinned in `e1_tests/test_tscheck_t10_ledger_registry.py:47` (currently 32). Each new
    migration adds 1.
- **Idempotency and cursors (T11):** follow the existing routes. `relationships/routes.py` (blocks and mutes)
  has `Idempotency-Key`, the cursor list and the canonical-404 patterns.
- **Policy and lifecycle facts:**
  - An erased or closing target: `modules/identity/public.py` `erased(d, ids)`; policy `providers.owner_facts` /
    `lifecycle.closing`.
  - Blocked: `relationships.store.blocked(d, a, b)`.
  - The neutral receipt must do the same work for every target class (Q-2: the same bytes, headers and timing).
- **Routes and contract:** after adding routes, regenerate `docs/contracts/openapi.json` with the existing contract
  tool (`python -m modules.platform_api.contract` has a snapshot subcommand; check `--help`).
  - The routes digest moves, and that change is approved for P1 routes only.
  - Pins to move: `tests/test_t17_p*` (the profile route digest pin) and the release/routes tests that count routes.
    Grep for `route_digest` and `count`.

## Expo entry points
- **Report entry on /u/[handle]:** in `mobile/src/features/relationships/card-screen.tsx`, the More button is
  `member-card-more-button` (line 87) and the menu is `member-card-menu` (line 92). Block and Mute sheets live
  there; add Report beside them.
- **Blocked-accounts rows:** `mobile/src/features/relationships/blocked-screen.tsx`.
- **Profile → My reports:** add a row to `ROWS` in `mobile/src/features/relationships/blocked-row.tsx`, the same
  way T18 added Delete account. Each row is gated by a flag; `safety.reporting` is always on.
- **Shapes to copy:**
  - the page and group: `mobile/src/features/auth/manage.tsx` (`Page`, `Group`);
  - buttons and errors: `features/auth/screens.tsx` (`Button`, `ErrorText`);
  - API calls: `authed()` in `features/auth/session.ts` (the T11 client: Idempotency-Key, refresh, problems).
- **A full T18 feature to model on:** `mobile/src/features/account/` (`api.ts`, `logic.ts`, screen,
  `__tests__/logic.test.mjs`).
- **Strings:** `mobile/src/i18n/strings.ts`, English and Hindi, every key in `requiredHindi`. The copy rule: no
  final `.` or `।`, no `!`, no `...`.
- **Contract:** add the new T19 routes to `mobile/src/contract/api-use.json` `unchecked`.
- **Checks:** mobile tests with
  `node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"` (63 at H1),
  `npx tsc --noEmit -p .` and `npx eslint "app/**/*.tsx" "src/**/*.{ts,tsx}"`.

## Preview demo (sign-in without spending codes)
`e1_tests/conftest.py` `fresh_email(slug)` and `sink_code(email)` each spend 1 real code. In Playwright, answer
`**/api/v1/auth/email/request` with a fake response so the page doesn't request a second code. T18 P3c/R2 used
2 codes per demo.

## Environment notes found at H1
- **`/tmp/tribe8_measure/` had been deleted**, probably by a tester cleanup. Without it, `test_t12_p2_contract`
  fails with FileNotFoundError, which is environmental. Run `mkdir -p /tmp/tribe8_measure` before a suite.
- **Never run CPU-heavy work during the full suite:** no Metro restart, no `tsc`, no `eslint`. The wall-clock tests
  measure the neighbours.
- **`.emergent/stripped_env_names` gets lines appended by the platform.** Commit it before any release step that
  needs a clean tree.
