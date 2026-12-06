# Tribe 19 · H1: the Tribe 18 routes move into mobile `uses`

T18-C1 is now the Released N-1. `mobile/src/contract/api-use.json` moved its 10 `unchecked` operations into `uses`,
and `unchecked` is now `[]`:
- blocks: `GET`, `POST`, `DELETE /{handle}`;
- mutes: `GET`, `POST`, `DELETE /{handle}`;
- deletion: `GET`, `POST`, `DELETE`, and `POST /code`.

The note now says new T19 routes go in `unchecked` and move after T19-C1.

## Deviation
**`effective_at` is no longer required** for `GET /api/v1/account/deletion` and `POST /api/v1/account/deletion`.
- The first check gave 2 findings, both `response_field_not_always_sent: effective_at`: the server's `DeletionOut`
  only requires `state` and `rev`, because `effective_at` is null when there is no deletion.
- The P3c `requires` lists had overclaimed it. The app already handles `effective_at: string | null`
  (`logic.ts`, `Deletion` type).
- This fix only became visible once the routes left `unchecked`.

## Checks
- **Contract:** `python -m modules.platform_api.contract check` gives `ok: true` with findings `[]`, against N-1
  T18-C1.
- **Contract tests:** `tests/test_t12_p2_contract.py` 10 passed, and `e1_tests/test_tscheck_t12_contract.py`
  passed. `/tmp/tribe8_measure/` was missing from the environment, so I created it again.
- **Full suite:** `python -m pytest -q -p no:cacheprovider` from `backend/`, with nobody writing under `backend/`:
  **`928 passed, 6 skipped`**, exit 0.
- **Gates:** events gate `[]`, policy gate `[]`.
- **Harness `--profile read-only`:** exit 0, hygiene clean.
- **Mobile:** tests 63/63, `tsc` clean, `eslint` 0 errors.
  - The P3c source test asserted that the deletion routes were in `unchecked`. It now asserts they are in `uses`.
    This is a test-only edit.
