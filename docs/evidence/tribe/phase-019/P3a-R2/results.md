# Tribe 19 · P3a-R2: the case read returns the subject's profile_rev and the staff vocab (D-79)

Labels: **measured** (run and seen), **inferred** (from code or results).

## Why
The Expo console (P3b) has to send `expected_profile_rev` and offer only the server's choices. Before this change,
the case read returned neither, and no staff route served the reason codes, actions, clearable fields or escalate
lanes. D-79 chose a separate, additive backend pocket before P3b.

## What changed (additive only)
- **`GET /api/v1/safety/cases/{id}`** gains two fields:
  - `subject.profile_rev`: the subject's current profile rev, to be sent back as `expected_profile_rev`;
  - `vocab: {reason_codes, actions, clearable_fields, escalate_lanes}`.
- **Vocab source:** `safety/policy.py`, the single source, through the new pure `policy.staff_vocab(role)`.
  - The actions are filtered by role, so a `moderator` gets no `hide_profile` or `unhide_profile` (`LEAD_ONLY`).
  - The vocab holds codes only: no accounts, handles or reporter identity.
- **Contracts:** response models `CaseSubject.profile_rev` and `Vocab`. The OpenAPI snapshot was refreshed
  (`contract snapshot`). Routes are unchanged, so the route pins are unchanged, and mobile `api-use.json` keeps the
  staff routes `unchecked`.

## Proof (measured)
`backend/tests/test_t19_p3ar2_vocab.py` (1 test, one loop, one client) checks:
- The lead's case read gives `subject.profile_rev` equal to the stored rev.
- `hide_profile` sent with that `profile_rev` applies (200).
- `vocab` equals `policy.staff_vocab("lead")`, and its `reason_codes` equal `policy.REASON_CODES`.
- The moderator's vocab has no `unhide_profile` or `hide_profile`.
- The vocab JSON contains none of the 6 account IDs or handles involved.

## Checks (measured)
- **Full suite:** `960 passed, 6 skipped` (1050 s), which is 959 plus 1. I restored the `measure.json` files the suite
  rewrote.
- **Gates:** contract `[]`, events `True []`, policy `[]`.
- **Read-only harness:** exit 0, hygiene clean (567 files).
