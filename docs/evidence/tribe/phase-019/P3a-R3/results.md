# Tribe 19 · P3a-R3: a revoke releases the account's claims

Labels: **measured** (run and seen), **inferred** (from code or results).

## The gap
A case stayed claimed after its holder's staff grant was revoked. The revoked account could no longer act, since every
staff route checks the live grant, but its claim hid the case from every other moderator until the 15-minute TTL ran
out. This was found by the P3b tester (iteration_23/24) and again in iteration 57.

## The fix
- **CLI:** `python -m modules.safety.ops staff revoke --account <id> ...` runs `staff.revoke`, which deletes the grant
  first, so no new claim can start. It then runs the new `staff.release_all(account)`.
- **Release:** `release_all` does one compare-and-set per case, on `claim.by` **and** `claim.fence`. A claim taken by
  someone else in between is never touched.
- **Result:** the released cases go back to their queues at once. Expired claims held by that account are cleared too.
- **Output and audit:** the command reports `released_case_ids`. The same accepted call writes one IDs-only
  `identity_audit` row, `safety_ops:staff_revoke`, which carries `released_case_ids`: case IDs only.

## Proof (measured, `backend/tests/test_t19_p3ar3_revoke.py`)
- Setup: an S0 case claimed by A.
- B's Claim next finds nothing.
- Revoke A gives `released_case_ids == [case]`.
- B's Claim next then gets that case at once, with a higher fence.
- A's renew, case read and action are each the canonical 404 (the same body as an unknown case, apart from
  `instance`).
- The revoke's audit row lists the case and no address.

## Suite (measured)
- **First full run:** `3 failed, 964 passed, 6 skipped`. All 3 failures were the tester's new T19 live checks from
  iteration 57 (`e1_tests/test_tscheck_t19_jrn102_103_gate.py`, `jrn104_105_hide.py`, `jrn106_108_actions.py`,
  untracked until the T19-C1 housekeeping).
- **Cause (measured):** with `-n 2 --dist loadscope` two of these modules ran at once on preview's one global claim
  queue and claimed each other's cases. Each passes alone, and all 3 pass in one process (`-n 0`: 3 passed). The same
  failure would occur before this fix (inferred: the claim order they assert does not depend on revoke).
- **Fix:** test-only, part of the C1 housekeeping. The three modules carry `pytestmark = pytest.mark.preview_quiet`,
  the existing exclusive lock with the T14-R1 precedent. They then passed with `-n 2` (3 passed).
- **Final full run (with the tester files marked):** `967 passed, 6 skipped` (1104 s). That is 960, plus the 1 new
  test, plus the tester's 6 T19 live checks. I restored the `measure.json` files the suite rewrote.
