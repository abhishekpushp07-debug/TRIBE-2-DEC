# T21 H2: legal follow-ups (REQ-187, REQ-188, JRN-129, D-98)

Labels: **[M]** measured, **[I]** inferred, **[G]** guessed.

## Server vocab (REQ-187)
- `policy.staff_vocab(role, legal=None)`: for a legal case it returns the same four keys with different values (additive, so N-1 clients keep working) [M]:
  - `actions` is `[LEGAL_INSTRUCTIONS[instruction]]` only while `legal.state == "received"`, otherwise `[]`. The mapping is `restrict` → `hide_profile`, `remove_avatar` → `remove_avatar`, `preserve` → `preserve`.
  - `escalate_lanes` and `clearable_fields` are empty.
- `staff.read_case` passes the legal block only for `kind: legal`. Non-legal cases keep the full role vocab [M].
- `actions.apply` still refuses any other action on a legal case, so a new client against the N-1 server (full vocab) cannot misapply one [I, from code].
- **Expo:**
  - `LEGAL_ACTION` and `legalVocab` were removed from `mobile/src/features/safety/legal-logic.ts`. They were added in `7fdf5ff`.
  - The case screen now passes `data` (the server vocab) to the action panel unchanged.
  - The node test asserts that there is no client mapping table and that the vocab passes through untouched.

## Legal release (REQ-188)
- In one CAS on the case, `legal release` now sets:
  - `legal.state: released` and `legal.release_decision`;
  - `open: false`, `state: closed`, `closed_at`, `claim: null`.
- **Decision-log row:** release upserts one `safety_decisions` row, `dec_legal_release_<case>`, with `action`/`reason_code` `legal_release`, `state: applied` and `basis: legal`. It holds IDs and codes only, never the reference.
- **Crash between the close and the row:** the next `legal release` writes the row and returns. A later one refuses.
- **Escalations and queues:** the watcher (`OUTSTANDING`) and the queues (`$match open: true`) read only open cases, so both stop [M, from code and test].

## JRN-129 (measured, `tests/test_t21_h2_legal.py`, `H2/measure.json`)
- **Before release:**
  - A legal lead claims a `preserve` L case. The case read's vocab `actions` is `["preserve"]` and `escalate_lanes` is `[]`.
  - The watcher at p50 + 1 s fires `p50`.
  - The queues show L `open` 1, through both the service and the staff API.
- **Release:** the case becomes `{open: false, state: closed, claim: null}` with `legal.state` `released`. Exactly 1 `legal_release` decision row is written, with the right staff and subject and no reference text.
- **After release:**
  - The watcher at p80 + 1 s returns `{}` (nothing outstanding). The case keeps `p50` only, with no `p80`.
  - Queues L `open` is 0, through both the service and the API.
- **Repeats and crash:** a second release refuses. After the decision row is deleted to simulate a crash, the next release rewrites it, giving 1 row. The release after that refuses.
- **Unit test:** each instruction maps to its one action. An `applied` or unknown instruction gives `[]`. The vocab keys are the same as the non-legal vocab.

## Expo checks [M]
- node:test 98/98 pass.
- `npx tsc --noEmit`: exit 0, no output.
- `npx eslint src/features/safety src/i18n`: exit 0, 0 errors.

## Suite and preview [M]
- **Full suite:** 1014 passed, 6 skipped, 0 failed (20:20) on the one run. Before it:
  - contract check `[]` vs T20-C1;
  - events gate `ok`, `[]`;
  - policy gate `[]`.
- **Harness:** read-only, exit 0, hygiene clean (621 files).
- **Suite leak:** the two suite runs (H1 and H2) left 114 tscheck accounts on preview, about 57 per run. These come from the live e1 checks [I]. The shared helper purged them (114). This leak is the source of the 7,457 found in H1 [I].
- **Preview after the purge:**
  - all 9 worker kinds unpaused, scopes `{}`;
  - breaker `closed` and not forced;
  - 0 open DLQ, staff 0, storage holds 0, every `safety_*` collection 0, 0 tscheck accounts.
- **Residue:** 229 objects, all from deleted owners, with 0 keys left.
- **Still on preview, pending a ruling (see H1):** the 98 non-tscheck `@resend.dev` accounts and the 26 orphan profile records.
