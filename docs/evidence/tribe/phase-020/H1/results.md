# T20 H1 — housekeeping (REQ-156, REQ-157; D-86)

Labels: **measured**, **inferred**, **guessed**.

- **REQ-156:** the 9 T19 operations moved from `unchecked` to `uses` in `mobile/src/contract/api-use.json`
  (`uses` 37 → 46, `unchecked` 9 → 0). `contract check` against N-1 `T19-C1`: `[]` (measured).
- **REQ-157:** `policy.LEAD_ONLY` is now `("unhide_profile",)`; the vocab offers `hide_profile` to `moderator` and
  `lead`, `unhide_profile` to `lead` only. `actions._validate` still refuses `unhide_profile` from a moderator with
  `403 action_not_allowed` (measured, tests below). The Expo console reads actions from the vocab, so no client change.
- **Tests updated (the lead-only hide pins):** `tests/test_t19_p3ar2_vocab.py` (moderator vocab has `hide_profile`, a
  moderator's hide applies 200), `tests/test_t19_p3a2_actions.py` (a moderator's `unhide_profile` is 403),
  `e1_tests/test_tscheck_t19_jrn106_108_actions.py`, `mobile/src/features/safety/__tests__/logic.test.mjs`
  (T19 routes in `uses`) — measured: node 18/18, focused pytest 5 passed.
- **Suite:** 970 passed, 6 skipped (measured).
- **Gates:** contract `[]`, events `True []`, policy `[]`; harness exit 0, hygiene clean (584 files) (measured).
