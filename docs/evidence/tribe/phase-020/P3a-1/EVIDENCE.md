# T20 P3a-1 · the legal instruction channel (CS-138; REQ-176, REQ-177, REQ-179-REQ-181; JRN-123, JRN-125; Q-7; D-86, D-92)

Labels: **measured**, **inferred**, **guessed**. Numbers come from `measure.json`, written by the one suite run.
Only synthetic legal cases and a synthetic reference were used.

## Built
- **Grant:** `ops staff grant ... --legal` gives the lead-only `legal` capability (`capabilities: ["legal"]`). It is
  refused for a moderator, and the audit row records `legal`.
- **Intake:** `ops legal intake` (`modules/safety/legal.py`).
  - The operator and the verifier must both be the account ID of a live lead with the `legal` capability.
  - Inputs are validated: authority, verification code (fixed list in `policy.LEGAL_VERIFICATION`), instruction,
    a reference of 1-120 characters (NFC, no control or hidden characters), and a `received-at` with an offset
    that is not in the future.
  - Anything invalid is refused (exit 2) with nothing written and no audit row.
  - The case: `kind: legal`, lane `L`, `received_at` in UTC, `due_at` = +3 h. The reference is stored only under
    `legal`. One audit row, IDs and codes only.
  - Members can't create one: `legal_order` stays unselectable (422), and triage never treats a legal case as a
    report case.
- **Claim and read:** only legal leads get legal cases from claim next.
  - The case read uses purpose `legal`. It adds `due_at_ist` and a `legal` block (authority, instruction,
    verification, state, `received_at` and `received_at_ist`) without the reference.
  - The evidence read with purpose `legal` returns the instruction, including the reference. Everyone else gets
    the canonical 404.
- **Apply:** through the existing actions route, with the one action the instruction maps to (`restrict` →
  `hide_profile`, `remove_avatar`, `preserve`); any other action gets `422 action_not_instructed`. It runs the
  intent-first flow, with a new `legal_hold` write point:
  - First, one owner-scope T16 **legal** hold (`hold_legal_<case>`) on the subject's assets refuses fresh asset
    reads at once.
  - `restrict`: the hidden row carries `legal: {case, decision}`.
  - `preserve`: the subject's cases, decisions and reports get `preserved_by`.
  - `remove_avatar`: revoked as before.
  - The decision records `fresh_denied_at` and `downstream_done_at` separately. The case records
    `legal.state: applied`.
- **No reopen:** while an instruction stands (intake until release):
  - `actions._restricted` refuses `unhide_profile` and appeal reversal.
  - unhide never deletes a hidden row that has a legal basis;
  - an appeal reversal of a legal-basis row only records.
  - T19-C1's own unhide check refuses too, because of the owner legal hold.
- **Release:** `ops legal release --case` by a live legal lead.
  - It sets `legal.state: released`, releases the T16 hold, removes the hidden row's legal basis and writes one
    audit row.
  - It is refused while an action holds the case lock, and a second release is refused.
  - After release the profile stays hidden until a lead runs `unhide_profile`, which is then allowed.
- **Time:** stored and compared in UTC. `policy.ist()` formats the IST display strings on the server.
- **No event:** intake and release emit none. The legal action keeps the existing IDs-only
  `moderation.action_applied`.

## Proofs (measured)
- **JRN-123:** received 10:00 UTC (given as 15:30+05:30), due 13:00 UTC, shown as `18:30 IST`.
  - Refused: a member, a non-legal lead, a non-legal verifier, a 121-character reference, a time without an offset,
    an unknown verification code and a member `legal_order` report.
  - Exactly 1 audit row. A non-legal lead's claim next gets nothing, and their evidence and case reads get 404.
- **JRN-125 / Q-7:** after the legal `restrict`:
  - card 404, avatar read grant refused (404), non-legal evidence 404, and both decision marks set.
  - Appeal reversal and `unhide_profile` both give `409 restricted_by_policy`.
  - T19-C1's `_restricted`, loaded from git and reading the live state, returns True.
  - `moderation.action_applied` has 0 subscribers, and a re-delivered report only opens a report case.
  - 0 lifted. A non-legal release is refused, the legal release writes 1 audit row, a second release is refused,
    and unhide then returns 200.
- **Crash:** 20 kills at each of 6 write points (`prepared`, `locked`, `legal_hold`, `effect`, `committed`,
  `reviewed`), alternating `restrict` and `preserve`, recovered by a same-key retry or the reconciler. Result: 100
  applied, 20 aborted, 0 violations (no half-done, no closed without applied, no applied without the effect, no
  hold or legal mark left after an abort, no double apply).
- **Reference:** 0 times in captured logs, 0 in every other collection of the test databases (events, audit,
  holds, profiles), and 0 in this evidence.

## Suite and gates (measured)
- **Suite, one run:** 995 passed, 1 failed, 6 skipped.
  - The failure is `test_t16_p5_breaker.py::test_recovery_readmits_gradually_and_keeps_the_provider_rate_within_budget`
    ("breaker not closed after 400 steps: half_open"). It is a wall-clock T16 breaker test that this pocket does not
    touch. It passed 3 of 3 times run alone (measured); a flake under suite load (inferred).
- **Gates:** contract `[]` against N-1 T19-C1, events `True []`, policy `[]`. Harness exit 0, hygiene clean.
- **Preview:** 0 legal audit rows from the refused CLI probes, 0 safety documents, staff empty, workers unpaused.
