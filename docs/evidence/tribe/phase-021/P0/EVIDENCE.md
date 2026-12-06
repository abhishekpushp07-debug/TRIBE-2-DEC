# T21 P0: test-data hygiene (D-99 rulings 1-3)

Labels: **[M]** measured, **[I]** inferred, **[G]** guessed.

## Match rule (`tests/harness/account_guard.TEST_ADDRESS`)
```
^((delivered|bounced|complained)\+[^@\s]+@resend\.dev|[^@\s]+@example\.(com|net|org)|[^@\s]+@[^@\s]+\.(invalid|test))$
```
- **What it matches:** Resend's reserved test sink, plus the RFC 2606 reserved domains. Nothing else is ever deleted.
- **Unit test:** `tests/test_t21_p0_hygiene.py` checks 6 addresses that must match and 8 that must not (for example a Resend address without the `+` tag, a look-alike domain that only starts with the sink domain, and a real webmail address) [M].

## The purge (`e1_tests/t21_p0_purge.py`)
- **How it deletes:** through `devhelp.purge_test_accounts`, by ID. It runs T16 disposition of the account's assets and profile record, then deletes its sessions, identities and the account.
- **Audit:** each run writes one `identity_audit` row (`test_hygiene:purge`) with the rule and the counts.
- **Collections queried** (all exist, none missing): `identity_accounts`, `identity_sessions`, `identity_identities`, `identity_deletions`, `profile_records`, `storage_assets`, `identity_audit`.

| [M] | before | after |
|---|---|---|
| accounts | 99 | 1 |
| on a test address (`delivered+…@resend.dev`) | 98 | 0 |
| not on a test address | 1 (same ID before and after) | 1 |
| sessions of test accounts | 155 | 0 |
| identities of test accounts | 119 | 0 |
| assets of test accounts | 6 | 0 |
| profile records of test accounts | 8 | 0 |
| profile records without an account (T18 erasure tombstones) | 26, all with a deletion record | 26, kept (D-89) |

- **Dry run:** 98 candidates, 98 matched, 0 kept. **Apply:** 98 deleted. Details are in `purge-dry-run.json` and `purge.json` [M].

## Session-end guard (`conftest.py` + `tests/harness/account_guard.py`)
- **Start:** the controller snapshots every `identity_accounts._id` and sets the ledger env. The shared helpers (`devhelp.make_account(s)`) append the IDs they create to the ledger.
- **End:** it sweeps (new IDs ∪ ledger IDs) ∩ still present ∩ test rule, through the audited purge. It writes one `identity_audit` row `test_hygiene:session_sweep` and `/tmp/tribe_last_session_sweep.json`.
- **Never swept:** an account created during the session that is not on a test sink. It is counted as `kept_not_test`, and the unit test proves it is kept [M].
- **Full suite** (`1016 passed, 6 skipped`, 0 failed, 20:21) [M]:
  - The guard swept 57 accounts (`candidates 57, matched 57, deleted 57, kept_not_test 0`).
  - After the run there were 0 test-address accounts and 0 of their sessions (1 account in total).
  - **Leaked accounts after a full run: 0.**
- **Deviation:** the 57 still come from live checks that do not delete what they create. The guard removes them at session end, but the individual checks were not each fixed in this pocket [M: count; I: source].
