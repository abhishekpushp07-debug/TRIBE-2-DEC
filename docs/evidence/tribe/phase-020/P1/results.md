# T20 P1 — CS-136 reviewer case evidence (REQ-160–REQ-165; JRN-115–JRN-117; Q-1–Q-3; D-86)

Labels: **measured**, **inferred**, **guessed**.

## What changed
- **`safety/access.py` (REQ-160):** pure `decide(staff, case, purpose, now)` → bool. Role (`moderator`, `lead`), the
  `legal` capability (`capabilities: ["legal"]`, lead only; representable now, used in P3), purpose (`review` on a
  report case, `appeal_review` on an appeal case, `legal` for the capability), the live claim on an open case, and
  scope (`platform`, `campus:<id>`, `tribe:<id>`) against the case `locality`. Used by the case read, the evidence
  read, the avatar media check and `actions.apply`, each with the grant read on that request (live, never cached).
  `live_grant` now accepts the three scope forms; the ops command still grants `platform` only, so campus and tribe
  scope exist only as fixtures until Tribe 23. `claim_next` serves only cases inside the grant's scope.
- **Case read (REQ-161):** `note_count`, and `notes` is always `[]` (kept in the shape for N-1 clients). Its access
  row gains `read: case`.
- **`POST /api/v1/safety/cases/{case_id}/evidence` `{purpose}` (REQ-162, REQ-164):** decided live; one
  `safety_access` row (`staff, case_id, at, read: evidence, purpose, kinds: [reporter_notes]`) is written before any
  content; then the notes (category, note, received time). Every refusal is the canonical 404.
- **Evidence snapshot (REQ-163):** `remove_avatar`, `clear_fields` and `hide_profile` intents carry `evidence`
  (fields shared beyond Owner, the avatar asset and the profile revision that pointed at it, the reason, the time)
  and `hold_until` = decision time + 14 days + 30 days. Written with the prepared intent, so a crash cannot lose it.
- **`case_evidence` hold (REQ-163):** for `remove_avatar` and `hide_profile`, `disposition.hold(scope asset, reason
  case_evidence, until hold_until)` through T16's public function, before the effect and again when settling; its ID
  is kept on the decision so it is placed once. An aborted decision releases it.
- **Expo (REQ-165):** the case screen shows the note count; "Show reporter notes" (`moderation-show-notes-button`)
  makes the evidence read with purpose `review`; the notes live in the `ReporterNotes` component state only (never
  the query cache, never storage) and "Hide notes" drops them. English and Hindi, no final `.` or `।`. The new route
  is in mobile `unchecked`.

## Proofs — measured (`tests/test_t20_p1_evidence.py`, `measure.json`)
- **Q-2:** 200 probes each, half on the case read and half on the evidence read (wrong purpose: evidence only, with
  `appeal_review`, `legal`, `bogus`, `REVIEW`): wrong scope (a `campus:c_north` fixture grant on a `c_south` case),
  unclaimed (another platform moderator), wrong purpose, revoked with a cached case answer. **800/800 canonical 404,
  byte-identical to a signed-out caller on the same path; 0 responses with note text or `note_count`.** The fixture
  grant reads its own campus's case (200).
- **Q-3:** 1 evidence read (200) and 1 evidence access row in the test: **0 reads without a row**. On preview, the
  two console evidence reads below left 2 evidence rows (measured).
- **Q-1 regression:** report receipt p95 **7.9 ms cold, 7.7 ms warm** (Must 400 ms), from the suite run (T19 meter).
- **JRN-117:** `hide_profile` on a subject with a photo: snapshot with the avatar and `profile_rev`; one hold, scope
  `asset`, reason `case_evidence`, operator `safety:<decision>`, `until − decision time = 44 days`; one `hold_placed`
  audit row. `clear_fields`: snapshot, no hold.
- **Decide:** 18 refusal cases (each axis) and 5 admitted cases, pure.

## Deviations (decisions for root)
1. **A T16 hold stops every read of the asset (measured: `reads.readable`; owner read 404 while held).** So:
   - while a profile is hidden, its owner cannot load their own photo either;
   - a lead's `unhide_profile` therefore **releases** the subject's `case_evidence` holds (the snapshots stay on the
     decisions). Without this, T19 Q-8 fails and a restored profile's photo stays unreadable for 44 days (measured:
     the Q-8 race test failed before this change);
   - our own `case_evidence` holds are not counted as a restriction by the unhide check (`_restricted`);
   - **`clear_fields` gets a snapshot but no hold**: a hold would hide a photo the action did not touch.
   A disposal-only hold kind in T16 would remove all three compromises (inferred).
2. The asset's own storage revision has no public getter; the snapshot records the asset ID and the profile
   revision. Assets are immutable once `ready` (inferred from `uploads`).
3. A crash between the hold insert and recording its ID can leave a second hold with the same `until` (inferred;
   over-retention, never under).

## Expo screenshots (real, 390×844, Expo web preview, this folder)
| # | file | shows |
|---|---|---|
| 1 | `01-en-case-note-count.jpg` | the case read: "2 with notes" and Show reporter notes, no text |
| 2 | `02-en-notes-shown.jpg` | after the tap: the two notes, Hide notes |
| 3 | `03-hi-case-note-count.jpg` | Hindi: "2 में नोट", "रिपोर्ट करने वालों के नोट दिखाएँ" |
| 4 | `04-hi-notes-shown.jpg` | Hindi: the notes and "नोट छिपाएँ" |

Seeded through the real API (`/tmp/lean/seed.py`, never committed): 1 lead, 2 subjects, 5 reporters, 2 reports;
2 sign-in codes from the operator sink; cleanup: 8 accounts, 2 reports, 1 case, 2 versions, 4 access rows, 4 assets,
2 grants, 2 profiles (measured).

## Suite and gates — measured
- Suite: **976 passed, 6 skipped** (first run: 14 failed — the new route's registry, digest and harness pins, and one
  breaker test that passed alone; all fixed, then the full run above).
- New routes digest `sha256:26ff38401aa8cfb695a2bc594e5ebb9fc6bc57d47a7c9d8cf9e63bab4b43ecce`.
- Contract `[]` (N-1 `T19-C1`; the change is additive), events `True []`, policy `[]`; harness exit 0, hygiene clean
  (590 files).
- Preview after: workers unpaused, scopes `{}`, 0 open DLQ, breaker closed, staff `[]`, safety collections 0. Two
  `case_evidence` holds left by the suite's live e1 tests on deleted test accounts were removed, and
  `e1_tests/t19_world.cleanup` now removes its decisions' evidence holds (after the suite run; not re-run).
  786 asset records of deleted test accounts predate this pocket (150 created today by the e1 runs) and were left
  (measured count; origin inferred).
