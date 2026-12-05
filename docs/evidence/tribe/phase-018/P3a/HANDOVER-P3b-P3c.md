# Handover: T18 P3b (the erase runner) and P3c (Expo, ops, the rest), from P3a

P3a gives you `identity_deletions` (pending, `effective_at`, `rev`), request, status and cancel routes, the
purpose-bound code, the `closing` fact in policy, and one notice each on request and cancel. These are the plug-in
points.

## P3b: the erase runner (backend)
- **Due work:** `identity_deletions` with `state: pending` and `effective_at <= clock()`. `deletion.clock` can be
  injected; tests patch it. A cancel after `effective_at` is already refused (409), so the runner can't race a
  late cancel.
- **The lease:** add kind `erasure` to `platform_events/leases.KINDS` (see `leases.grant` for slots), and follow the
  `platform_events/worker.run_forever` pattern. Each stage is a compare-and-set from a recorded stage to the next
  (`stage: 0..8` on the deletion document or on `identity_erasure_cases`), so a kill -9 resumes at the recorded
  stage. Kill-test patterns: the T14 P2 tests (`spawn_worker` subprocess) and the T16 P6 tests.
- **Stages:**
  1. **Sessions and identities:** `devices.revoke_family` for every session (`devices.end_others` with
     `current=""` ends them all), plus the account's refresh tokens; remove identities and backup emails.
  2. **Watermark:** `platform_events/restrictions.restrict(db, entity_id, watermark, reason="erasure")` then
     `settle`. `SOURCES` includes `identity_accounts`, `profile_records`, `relationships_blocks` and
     `identity_deletions`; `settle` is race-safe since T17-R3.
  3. **Storage:** the T16 P6 disposition / crypto-shred path with reason `erasure`. Legal holds are respected; a
     held asset stays and the case records it.
  4. **Profile:** tombstone `profile_records`, and retire the handle into a retired set. `profile.store.new_handle()`
     (called by `store.commit` on the first write) must check that set, and the unique index on
     `profile_records.handle` already exists.
  5. **Projection:** mark the projection (`security_state`) restricted.
  6. **Relationships:** `relationships_blocks` holds one document per pair, `by: [{account, at}]`, with `rev` CAS
     through `store._write`, which emits `policy.relationship_changed`.
     - Blocks *by* the account: remove its `by` entry.
     - Blocks *of* the account: keep them. That keeps the other person protected; `_id` is an opaque hash, but
       `pair` and `by.account` hold IDs only.
     - Mutes (`relationships_mutes`): delete those where `viewer` is the account; mutes of the account can go too.
     - Document this.
  7. **Register:** write `identity_erasures` (IDs only, `erased_at`).
  8. **Close the case:** `identity_erasure_cases` records, per stage, what was purged, what was kept restricted
     (security audit rows, IDs only, with a retention period) and what was held. It holds no personal data.
- **Dominance (Q-5):** after erasure, `identity_erasures` (or the watermark) must win over:
  - `policy.providers.owner_facts` and `viewer`: extend `Lifecycle` in `identity/deletion.py` to also answer
    erased;
  - replay (`platform_events/replay.py`) and every consumer (`consumer.py`, `security_state.py`);
  - profile reads (`profile/store.get`, `read_for`, `card`);
  - storage grants (`policy/media.py`, `platform_storage/reads.py`).
  - Drills: replay the old events, inject a delayed `profile.changed`, and restore old `profile_records` and
    `storage_assets` documents.
- **The same email afterwards** must create a new account (`accounts.py` `new_account`): the old identities are
  gone after stage 1, and the old ID is never reused.
- **Notices:** nothing after the erase. The only deletion notice types are the two P3a ones, and
  `consumer._handle` skips `no_main_email` once identities are gone.
- **Ops:** `ops identity erasure status|list|case` shows IDs only and is audited. See `platform_events/ops.py` and
  `platform_storage` ops for the CLI patterns.

## P3c: Expo
- **Settings → Delete account:** add a row beside Blocked and Muted accounts in
  `mobile/src/features/relationships/blocked-row.tsx`. Its `ROWS` takes `{flag, label, href, testID}`; the flag is
  `identity.erasure`.
- **The flow:** explain what is deleted and what is kept (and why), the 14 days, and how to cancel. Then
  `POST /api/v1/account/deletion/code`, the code entry, `POST /api/v1/account/deletion {code}`, the pending state
  with the date and Cancel (`DELETE ?rev=`), and `GET` for the status after sign-in.
- **Mobile `src/contract/api-use.json`:** add the 4 deletion routes to `unchecked` (they aren't in N-1 = T17-C1).
- **Preview UI sign-in without burning the sink:**
  - Get a code: `cd backend && python3 -c "import sys; sys.path.insert(0,'e1_tests'); from conftest import
    fresh_email, sink_code; e=fresh_email('slug'); print(e, sink_code(e))"`.
  - In Playwright, route `**/api/v1/auth/email/request` to a fake `{"status":"sent","expires_in":600}`, then type
    the code (welcome-email-button, email-input, email-continue-button, code-input, code-continue-button,
    age-confirm-button).
  - That is one sink code per sign-in. The erasure code needs one more, so use the fresh-sign-in proof (under 10
    minutes) to avoid it where you can.
  - A live request sends a real notice; budget for it.
- **Note:** another member's real card is "unavailable" in preview (no campus providers yet). Use the backend
  fixture worlds for visibility proofs.

## Pins every pocket must move
- `e1_tests/test_tscheck_t13_jrn10_regression.py` (`DIGEST` and the route lists).
- `e1_tests/test_tscheck_t16_jrn64_regression.py` (the digest suffix).
- `e1_tests/test_tscheck_t10_ledger_registry.py` (migration count, now 31).
- `tests/test_tribe5_flags_api.py` (the known flags).
- `tests/test_t13_p1_outbox.py` (registry version, now 15).
- `tests/test_t15_p1_contracts.py` (the producer and consumers for a new event type).
- `tests/harness/added_routes.py`.
- `docs/contracts/{openapi,events}.json` snapshots (`python -m modules.platform_api.contract snapshot`,
  `python -m modules.platform_contracts.gate snapshot`).

## Running suites
Nobody may write under `backend/` during a full run: uvicorn `--reload` restarts the preview API that the ingress
tests use. T14 Q-3 has an unmeasured warm-up run (D-64); don't remove it.

## Added before P3b started: verified entry points (no code written)
- **Watermark (stage 2):** `platform_events/restrictions.restrict(db, entity_id, reason, operator, at=None)` takes a
  **sync** pymongo `db` (the operator CLI's), validates `reason in REASONS` and calls `check_operator`.
  - Add `"erasure"` to `REASONS`.
  - Then call `settle(db, entity_id, watermark)`, also sync.
  - From the async runner, use a sync client (see `tests/worker_db`), or `asyncio.to_thread`.
- **Storage (stage 3):** `platform_storage/disposition.py`.
  - `_due()` selects by purpose, retention and watermark. For erasure, select the owner's `LIVE` assets
    (`ready`, `revoked`) directly and mark each `disposition: "pending"`, as `run_pass` does.
  - Then call `finish(d, aid)`, which does steps 3–5 and the crash resume and returns the case state: `held` when
    `holds_for()` finds a hold, otherwise disposed.
  - `holds_for(d, a)` and `held(d, a)` check holds, and `_block(...)` records a held case.
  - The watermark from stage 2 already makes `_due()` treat the owner's assets as restricted; erasure skips the
    retention wait.
- **Leases:** `platform_events/leases.KINDS = {"relay": 1, "security_notice": 2, "replay": 1, "security_state": 1,
  "storage_sweeper": 1}`. Add `"erasure": 1`. `grant`, `heartbeat` and `status` already work on any kind.
- **Projection (stage 5):** `security_state.py` skips restricted classes at line ~150 (`restricted_class`). Find
  where it writes the per-account projection and set its restricted marker there.

## P3c notes (Expo, ops, the rest)
- The P3c Expo notes above still hold.
- **Ops:** if P3b doesn't ship `ops identity erasure status|list|case`, P3c must. It shows IDs only, and every call
  writes an `identity_audit` row (see `platform_events/ops.py` for the audited CLI pattern).
- **After the erase, the app shows Welcome:** every session is revoked in stage 1, so the next authed call gets 401.
  The auth client then clears the session and the cache (T9-R1) and routes to Welcome. Only a test is needed.
- **Mobile `api-use.json`:** add the 4 deletion routes under `unchecked` (absent from N-1 = T17-C1).

## Added by P3b-1: notes for P3b-2
- **Runner:** `modules/identity/erasure.py`. `run_pass(d, now=None)` checks the `identity.erasure` flag, then
  `ops pause erasure`, then reads for due work. An idle pass writes nothing. Only then does it take lease kind
  `erasure` (1 slot). `claim()` does the one compare-and-set from `pending` to `erasing`; `deletion.cancel` matches
  `pending` only, so it returns 409 from then on. `erase(d, acc)` resumes from `identity_erasure_cases.stage`.
- **Stage contract:** `RUN[n](d, acc)` does the work and returns an IDs-only record (`purged`,
  `retained_restricted`, `held`). Then a compare-and-set moves `stage` from n-1 to n and writes `stages.<n>`. Every
  stage body must therefore be safe to run twice. A kill lands between the work and the compare-and-set
  (`ERASURE_KILL_AT`, tests only).
- **Stages 3–6** are `_deferred(n)` no-ops, recorded as `{"deferred": ...}`: 3 storage, 4 profile, 5 projection,
  6 relationships. Replace the `RUN` entries in place and keep the numbering.
- **Stage 2:** `restrictions.restrict` already settles the work and calls `projection.on_restricted`. Stage 5 may
  only need to verify and record this. On a resume, stage 2 only settles again, because a second `restrict` would
  add another audit entry.
- **Deletion row:** it moves from `erasing` to `erased` only after the stage 8 compare-and-set (in `erase`, which
  is idempotent).
- **Closing state:** `deletion.HIDDEN` (`pending`, `erasing`, `erased`) keeps the account closing, so it never
  becomes visible again. P3b-2's dominance checks are still owed: the erase register, profile reads, storage grants
  and replay.
- **Stage 1:**
  - It unsets `identity_accounts.email`.
  - It replaces `primary_identity` with `erased:<id>`, because that index is unique and not sparse.
  - It deletes the account's `identity_identities` rows.
  - It revokes every session through `devices.end_others(d, acc, "")`.
- **Scheduling:** the runner is not scheduled yet. P3b-2 should call `run_pass` from the worker loop, or add an
  `ops identity erasure` command together with `status|list|case`.
- **Pins moved in P3b-1:** the lease kind lists in `tests/test_t13_p3_leases.py`,
  `e1_tests/test_tscheck_t13_jrn8_ops_cli.py` and `e1_tests/test_tscheck_t13_jrn2_pause_resume.py`. P3b-1 added no
  routes, migrations, flags or event types.

## Added by P3b-2: notes for P3b-3 (the dominance drills and `ops identity erasure status|list|case`)
- **All eight stages are real.** The stage bodies live in the modules that own the data, and
  `identity/erasure.py` only orders them and records the result:
  - stage 3 is `platform_storage.disposition.erase_owner`;
  - stage 4 is `profile.store.erase`;
  - stage 5 is `platform_contracts.projection.on_restricted`;
  - stage 6 is `relationships.store.erase`.
  
  The contract gate's `direct_access` rule enforces this ownership. `identity/erasure.py` is on the
  T16 P5 storage-import allowlist (worker path only).
- **Scheduling:** the events worker runs a fourth loop, `erasure_step`. It runs at most every `ERASURE_EVERY_S`
  (30 s) and only while `platform.events_workers` is on. It calls `run_pass`, which checks `identity.erasure` and
  `ops pause erasure`. An idle pass is reads only.
- **Events after erasing begins:** two state-change events, each written once:
  - stage 4 writes one IDs-only `profile.changed` (the filter `state != erased`);
  - stage 6 writes one `policy.relationship_changed` per pair where the account had blocked (through `_write`).
  
  There are no notices.
- **Retired handles:** they go in `profile_retired_handles` (`profile.0003`, unique on `handle`).
  `profile.store.new_handle(d)` is now **async** and skips retired handles. `retire_handle` is an idempotent
  upsert.
- **Tombstone:** the profile row keeps `_id`, `state: erased`, `fields: {}`, the revisions and `erased_at`. Its
  handle is unset, so the old card link returns 404.
- **P3b-3 dominance drills still owed:**
  1. Replay old events at a consumer and check that the T14 watermark refuses them.
  2. Inject a delayed `profile.changed`.
  3. Restore an old `profile_records` document (with fields and handle) after the erase. Profile reads must check
     `identity_erasures` or the watermark and serve nothing.
  4. Restore an old `storage_assets` row (with `wrapped_key`). Read grants must refuse the owner, because the
     watermark covers the pin.
  5. Show that policy reports `erased`. The lifecycle provider currently reports `closing` for `erasing` and
     `erased` (`deletion.HIDDEN`); P3b-3 should add a distinct `erased` fact from the register.
- **Ops:** `ops identity erasure status|list|case <id>`. IDs only and audited. Read `identity_erasure_cases`
  (`stage`, `stages.<n>`, `closed_at`) and `identity_erasures`.
- **Pins moved in P3b-2:**
  - the ledger, 31 → 32 (`profile.0003`);
  - `tests/test_t17_p2_card.py` (`new_handle` is now async);
  - the T16 P5 `ALLOWED` storage-import list.
  
  P3b-2 added no routes, flags or event types.

## Added by P3b-3: notes for P3c (the Expo Delete account flow)
The backend for deletion is now complete: request, grace and cancel (P3a); the staged erase (P3b-1, P3b-2); and the
erased fact and dominance (P3b-3). P3c is Expo only. It uses the four P3a routes and adds no backend routes. The
"## P3c: Expo" section above still applies. In addition:
- **What the screen must say** (REQ-111/112 copy), in English and Hindi:
  - **Deleted:** sign-in, the profile and card, photos (unless under a legal hold), your blocks and mutes, and
    other people's mutes of you.
  - **Kept, IDs only:**
    - security audit rows (400 days);
    - other people's blocks of you, so they stay protected;
    - an erase register entry (account ID and date only).
  - **Timing and cancelling:** the 14-day wait, and cancelling by signing in during it.
  - Do not show any of the numbers above as a promise you cannot keep.
- **States:** `GET /api/v1/account/deletion` returns `none | pending | erasing | erased`. The app only ever sees
  `none` or `pending`:
  - Once `erasing` starts, every session is revoked and the app gets 401. Send the user to the signed-out welcome
    screen with a neutral "This account is closed" note, and never retry sign-in for the old account.
  - `DELETE ?rev=` returns 409 once erasing has started. Show "Deletion has already started", not a retry.
- **Signing up again with the same email** creates a new, empty account (a new ID). The app must not cache or
  restore anything from the old account: clear the local profile, blocked and muted caches, and any avatar images
  cached in `expo-image`, on 401 after deletion.
- **Cards of erased members** return the canonical 404 ("unavailable"), as for any unknown handle. No special case
  is needed.
- **Testing in preview:** the erase cannot happen in preview during the 14-day wait. For UI proofs, use the
  backend fixture `tests/test_t18_p3b1_erasure._world` and `_due` in backend tests. For the screens, use mocked
  route responses (`erasing` → 401). Do not run a real erase in preview.
- **Ops for support:** `python -m modules.identity.ops erasure status|list|case <id> --operator <name> --reason
  <text> [--dry-run]`. Output is IDs only, every call is audited, and `@` is refused in `--operator`.
