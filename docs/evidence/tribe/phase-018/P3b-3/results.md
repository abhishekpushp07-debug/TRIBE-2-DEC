# Tribe 18 · P3b-3: the `erased` fact, dominance drills (Q-5), `ops identity erasure`, Q-7 (CS-024; D-65)

Backend only. Every test uses the fake store, the fake mail sink and the fake send provider: 0 real codes, 0 real
storage writes, 0 real sends.

## Built
- **The `erased` fact:**
  - `identity.public.erased(d, ids)` reads the register `identity_erasures`. It is the one way other modules
    learn of an erasure.
  - `deletion.Lifecycle.erased` answers it for the policy.
  - `closing` and `closing_among` also include erased accounts, so a lost or restored deletion row changes
    nothing.
- **Where the register or the watermark is now checked:**

  | Surface | Check |
  |---|---|
  | Policy (`owner_facts`) | `OwnerFacts.erased`. When set, nothing else is looked up, campus is `None` and the account is not Public-eligible. |
  | `profile.store.subject` | Sets state `erased`, and `decide` denies every non-active state. |
  | Policy (`viewer`) | An erased viewer gets the anonymous `Viewer`. |
  | Replay (dry run and apply) | The dry-run plan marks an erased entity `restricted` whatever the event's date. Apply re-checks through `consumer.handle`. |
  | Consumers (`restrictions.covers`, used by security_notice and storage reads) | The watermark, plus the register for a restricted entity. |
  | Security_state projection (`projection.covered`) | The same rule, so a restricted row never widens. |
  | Sessions (`authenticate`, `refresh`) | A restored session or token of an erased account is refused with 401. |
  | Profile reads (`/me`, card, preview) | Card: the watermark state plus the erased subject. `/me` and preview: the session check. |
  | Storage grants and media | `reads.readable` checks `restrictions.covers` on the owner. |

- **Hot path:** erasure always sets the watermark at stage 2, before the register is written at stage 7. So the
  register is read only for entities that already have a watermark, and unrestricted events cost no extra read.
  The T15 Q-3 notice lag was re-measured with this rule: p95 4.03–4.11 s, against 4.11–4.76 s on the P3b-2 tree,
  under the 5 s Must.
- **`python -m modules.identity.ops erasure status|list|case <id> --operator X --reason Y [--dry-run]`:**
  - Output is IDs, stages, counts and times only.
  - Every call writes one `identity_audit` row (`erasure_ops:<cmd>`).
  - `@` in the operator or reason is refused, and so is `case` without an ID. Refused calls are not audited.
  - `--dry-run` lists the rows due now and claims nothing.

## Drills (`tests/test_t18_p3b3_dominance.py`, 7 tests), each run after a completed erase
- **The fact itself:** `owner_facts` reports erased. `decide` denies every field to Y and to X, even on the
  restored pre-erase profile document. An erased viewer gets the anonymous `Viewer`.
- **Q-5 (a), replay:** two old events, one dated before the watermark and one after it.
  - The dry run plans 2 `restricted` and 0 `would_apply`.
  - Apply gives `{restricted: 2}`, with 0 sends.
- **Q-5 (b), delayed events:** two delayed security events (before and after the erase) and a delayed
  `profile.changed`.
  - Relay and consume give 0 notices, and every receipt is `skipped:restricted`.
  - A direct `ids_only` update to the projection returns `restricted`. The row stays restricted with
    `locked: null`.
- **Q-5 (c), a restored replica:** the old `profile_records` row (with fields and handle) is put back, along with
  the old `storage_assets` rows (with wrapped keys), the old account record, the sessions (un-revoked) and the
  tokens. Then:
  - the card gives the canonical 404, byte-identical to an unknown handle;
  - the grant and media give 404;
  - `/profile/me` and `/auth/me` with the old session give 401;
  - `read_for` returns `{}`;
  - 0 fields and 0 bytes are served.
- **Q-5 (d), same email:** signing up again gives a new account ID.
  - A forced collision with the old handle is skipped, so the old handle is never reissued.
  - The old card stays the canonical 404.
- **Ops:** checks `status`, `list`, `case` and `status --dry-run`.
  - The output has no `@`, email or handle, and there are 4 audit rows.
  - The dry run claimed nothing.
  - An operator containing `@` is refused, and nothing is audited.
- **Q-7:** `subject()` with the erased fact plus `decide`, over 10,000 calls with half the subjects erased:
  p50 6.7 µs, **p95 7.0 µs**, p99 9.7 µs (Must 500 µs).

The per-drill numbers are in `measure.json`.

## Checks
- **Full suite:** `python -m pytest -q -p no:cacheprovider` from `backend/`, with nobody writing under `backend/`:
  **`922 passed, 6 skipped, 323 warnings in 952.86s`**, exit 0.
- **Discarded first full run:** `1 failed, 921 passed`.
  - The failure was `test_t16_p5_breaker.py::test_recovery_readmits_gradually_and_keeps_the_provider_rate_within_budget`.
    It is a sped-up wall-clock breaker test that ended with "half_open after 400 steps" under suite load.
  - It passed 3 times out of 3 on its own, and the code it exercises is unchanged by this pocket.
  - It is a load-sensitive test without `load_isolated`. Whether to mark it is root's call.
- **Gates:** contract check `ok` with `[]`, events gate `[]`, policy gate `[]`.
- **Harness `--profile read-only`:** exit 0, hygiene clean.
- **Preview:**
  - every kind unpaused; `scopes` is `{}`;
  - the storage breaker is `closed` and not forced;
  - 32 of 32 migrations are completed.

## Deviations and findings
- **Q-7 scope:** it measures the pure decision path (`subject` plus `decide`). The erased lookup in
  `owner_facts` is one `_id` read of the register, a database round trip, so it is not part of the
  microsecond budget.
- **The runner is off in preview:** `ops identity erasure status` reports `flag_on: false`. `identity.erasure`
  has audience `test`, and the runner evaluates it with no account. So the scheduled runner never erases anything
  in preview, which is safe. The tests switch it on explicitly. To run the runner in preview, root must change the
  flag rule.
