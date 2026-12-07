# Tribe 21 P4: restrict picker, lead Lift, restricted-member notice (REQ-198, REQ-199, JRN-135)

Labels: **measured** = observed in this pocket's runs; **inferred** = reasoned from code; **guessed** = not verified.

## Commits

- R docs `f1fa47e`: D-105 to D-108 in the decision register and STATUS (docs only)
- P4a `ed65a3d`: the staff case read gains `restrictions` (the subject's active restrictions: `restriction_id`, `capabilities`, `until`) so the console can offer the lead's Lift. Additive; no new route; contract check `[]`
- P4b: Expo console picker, lead Lift, member inline notice, strings, client manifest, unit tests, this evidence

## Why P4a was needed (inferred from code)

- The case read already carried the server vocab (actions, reason codes) but not the restrict capabilities, durations, or the subject's active restriction IDs; Lift needs a `restriction_id`
- The member side needs no new read: `GET /api/v1/safety/notices/mine` already carries the restriction (capabilities, until, state), and a refused write already answers `403 restricted {capability, until}`

## What ships

- Staff console (`case-screen.tsx`): "Restrict account" opens capability and duration pickers built only from the case read's vocab; reason from the server's reason codes; confirm shows the action, capabilities and duration; submit uses the existing intent-first flow with expected case and profile revisions and an idempotency key; `409 case_changed` / `subject_changed` keep the existing refresh
- Lead only (`canLift`): an "Active restrictions" panel lists each restriction with capabilities and until (IST), and Lift with a reason; moderators see no panel (measured: 0 for the moderator)
- Member inline notice (`restriction-notice.tsx`, `restriction-banner.tsx`): on Edit profile (`profile.edit`), Photo (`profile.avatar`), member card block and mute (`relationships.block_mute`), and the appeal form (`safety.appeal`); shown before the attempt from my notices and always after a `403 restricted`; the draft stays; no notice on the report sheet (`safety.report` is never restricted)
- Until: stored UTC, shown in IST as the last whole minute before the end; EN and HI; no final `.` or `।`

## Proof

- Backend suite after P4a (backend restarted first): **measured** 1044 passed, 7 skipped, 0 failed, exit 0
- P4a test `test_t21_p4a_console_restrictions.py`: **measured** pass (lists 1 before Lift, 0 after; moderator sees the list; not-staff and no-live-claim get the canonical 404)
- Mobile unit (`src/features/safety/__tests__/restrictions.test.mjs`): pickers from server vocab only, lead-only Lift, IST until, no final period, 403 restricted mapping, no report notice; **measured** all feature tests 0 failed, strings test pass
- `tsc --noEmit`: **measured** no errors
- Lint (eslint) on touched mobile folders: **measured** clean

## JRN-135 live on preview (measured)

1. Synthetic reporter files a report; audited CLI staff grants make one moderator and one lead
2. The moderator claims and, in the console UI, restricts the subject: Editing the profile, 7 days, Harassment (screens 01, 02); server: 1 restriction, 1 decision
3. The member opens Edit profile: the notice shows before any attempt (03); saving answers `403 restricted profile.edit`, the notice stays and the draft is kept (04); HI dark (05)
4. Stored until `2026-12-14T09:11:06.209Z` is shown as `14 Dec 2026, 2:41 pm IST`
5. A second report opens a case the lead claims; the lead sees the panel (06 EN dark, 08 HI light), picks a reason (07) and lifts; server: lifted, 1 lift decision; after reload the panel is gone
6. The member's notice is gone and saving answers "Saved"
7. HI light picker (09)

Note (measured): straight after the lift message the row still counted 1 before the refetch landed; on reload it was 0 (inferred: refetch timing, the handler calls refetch)

## Preview end state (measured)

- 5 synthetic accounts created, 5 deleted; staff rows 0; cases 0; restrictions 0
- Accounts 2 (real IDs unchanged), test addresses 0, tombstones 26, DLQ 0, revocations 0, no worker paused, breaker closed, schema 49 completed
- Diff against the post-P3 baseline: none

## Open items for root

- The case read lists restrictions to any staff with a live claim (moderators too); only the UI limits the panel to leads, and Lift itself is lead-only on the server
- HI capability wording reads "प्रोफ़ाइल बदलना पर … तक प्रतिबंध है"; a copy pass may prefer another form (guessed: acceptable)
