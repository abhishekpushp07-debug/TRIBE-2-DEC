# T21 H1: housekeeping (REQ-186, JRN-128, D-97)

Labels: **[M]** measured, **[I]** inferred, **[G]** guessed.

## 1. Mobile api-use
- The 5 T20 operations moved from `unchecked` to `uses`, and `unchecked` is now `[]` [M]:
  - `POST /api/v1/safety/cases/{case_id}/evidence`
  - `GET /api/v1/safety/notices/mine`
  - `POST /api/v1/safety/appeals`
  - `GET /api/v1/safety/appeals/{case_id}`
  - `POST /api/v1/safety/appeals/{case_id}/decisions`
- `notices/mine` now `requires` only its top-level fields (`notices`, `next_cursor`) [M].
  - **Why:** the client check compares top-level response fields only. The first run, with the item fields listed, gave 6 `missing_response_field` findings.
- `python -m modules.platform_api.contract check` against N-1 = T20-C1 gives `findings []`, `ok true` [M].
- Two mobile node tests that asserted the routes were in `unchecked` now assert `uses` [M]. Mobile node:test: 98/98 [M].

## 2. Cut drift check (`modules.platform_release.candidate`)
- `PLATFORM_OWNED = (".emergent/",)` is the only addition to the ignored set. The full ignored set is: `docs/` and `memory/` (documents), the stamp, and `.emergent/` [M].
- The check is now `drift()`. It runs **before** the perf passes (so a bad tree no longer burns them) and again in `build()` **after** them, which is where T20-C1 refused [M].
- The new tests are in `tests/test_t21_h1_cut_drift.py`: 5 tests, and they passed with `test_candidate.py` (17 passed) [M].
  - **Setup:** each is a dry cut through `candidate.main` against a real temporary git repo. The perf stub rewrites a file *during* the passes.
  - **Passes:** `.emergent/stripped_env_names` rewritten during the passes. The manifest is written, `perf.passed` is 3, and the file is listed under `uncommitted_documents`.
  - **Refuses:** a served file `backend/server.py` rewritten during the passes gives rc 2, no manifest, and "tracked files differ from HEAD: ['backend/server.py']". The same happens for the test file `backend/tests/test_x.py`.
  - **Refuses early:** served drift before the passes gives rc 2, and the perf gate is never called.

## 3. Storage residue (`e1_tests/t21_h1_trace.py`, read-only, IDs only)
- **What "residue" is [M, from code]:** `platform_storage.ops status` `residue` is the sum of `residue_objects` over `storage_reconcile` cases.
  - Each disposed asset's recorded attempt objects are counted once, when its case opens. The key is shredded, so the object is ciphertext with no key.
  - The provider has no delete operation (`provider.py` has only `put` and `get`), so residue is a count of crypto-shredded objects, not live data.
- **Before H1 cleanup** (`residue-trace-before.json`) [M]:
  - 74 cases, 74 objects, 56,552 bytes. The figure was 68 at the T20-C1 cut; the 6 since were added by later test runs [I].
  - All are `owner_deleted | disposed | avatar | closed`, `reason: erasure`, and `keys_left: 0`.
  - They belong to 37 deleted owners. None of those owners has an `identity_deletions` row. That matches the shared helper (`devhelp.delete_accounts`, tscheck-only, no member deletion flow), so they are synthetic [I].
  - Real vs synthetic is not measurable after deletion, because no address is left.
- **Disposal:** nothing further was needed. All of it has already been through the existing audited rule (T16 disposition: case closed, no key left) [M].
- **After H1 cleanup** (`residue-trace-after.json`) [M]:
  - 217 cases, 217 objects, 83,472 bytes, still all `owner_deleted | disposed | avatar | closed`, with 0 keys left and 108 deleted owners.
  - The tscheck purge below disposed 143 more synthetic avatars through the same rule.

## 4. Synthetic-data counts (real field names) [M]
- The earlier checks queried collections named `accounts` and `profiles`. Those collections do not exist or are empty, so the "0 synthetic accounts" reported at T20-C1 and P3b was **wrong**.
- The real collections are:
  - `identity_accounts.email`
  - `profile_records` (`_id` = account)
  - `identity_sessions.revoked_at`
  - `storage_assets.owner`
- **Before:**
  - 7,556 accounts, 7,555 of them on `@resend.dev`. Of those, 7,457 contain `tscheck` and 98 are other manual test addresses; 1 account is not a Resend address.
  - 16,485 live sessions and 151 assets belonged to synthetic accounts.
- **Purge:** the 7,457 tscheck accounts were deleted with the shared helper (`devhelp.delete_accounts`, 250 per batch: disposition, then sessions, identities and the account).
- **After:**

| Count | Value |
|---|---|
| Accounts | 99 |
| `@resend.dev` accounts (none tscheck) | 98 |
| Live sessions on those accounts | 82 |
| Assets on those accounts | 6 |
| Profile records on those accounts | 8 |
| Profile records with no account | 26 |
| Staff | 0 |
| Storage holds | 0 |
| Open DLQ | 0 |

- **Not deleted:** the 98 non-tscheck test accounts and the 26 orphan profile records.
  - The shared helper refuses non-tscheck accounts, and I know of no audited rule for orphan profile records in this pocket. Both are reported for a ruling.
  - The 98 include the 2 P3b staff accounts: my P3b check looked at the wrong collection, and the helper skipped them [I].
