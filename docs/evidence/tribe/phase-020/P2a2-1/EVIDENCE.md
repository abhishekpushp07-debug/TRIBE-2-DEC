# T20 P2a2-1 · notices and appeal submission (CS-137; REQ-166-REQ-169, REQ-173; JRN-118, JRN-119; Q-4, Q-8; D-89)

Labels: **measured**, **inferred**, **guessed**. Numbers from `measure.json` (written by the one suite run).

## Built
- `GET /api/v1/safety/notices/mine` (T11 cursor on decision time and ID) and `POST /api/v1/safety/appeals`
  (`modules/safety/appeals.py`, `appeal_routes.py`).
- The appeal is a `safety_cases` document, `kind: appeal`, `_id` `apl_<decision>`, lane `A`, `due_at` = received
  + 7 days. Creating it sets `appeal_lock` on the original case. The action lock refuses a locked case with
  `409 case_changed`.
- Lane `A`: in `policy.QUEUES` (the queues API and the ops view), in `SEVERITY_ORDER` after S0 and L (claim
  next, by `due_at`) and in the grant lanes. `excluded_staff` (the original decider and every staff ID that decided,
  read or claimed the original case) is never handed the appeal by claim next. Deciding is P2a2-2.
- **Window, D-89 ruling 2:** the order of checks is subject, statement, accepted key, window, existing appeal,
  create. Accepted keys are hashed and kept on the appeal, so a same-key retry returns it even past the 24 h T11
  record and after the close. Open while `received_at < decision time + 14 days`, decided by the server clock.
- **Event:** none. No consumer needs `moderation.appeal_received`: triage is report-only and lane A reads the cases
  (inferred).

## Proofs (measured)
- **Q-4:** 200 rounds. Each round includes identical retries, mismatched bodies, overlapping first requests (3
  keys), overlapping repeats, and same-key retries both inside the T11 record and past it. Rounds also cover
  new keys at the exact close, 1 µs before it and after it, plus first requests after the close.
  Result: 0 extra appeals, 0 wrong window decisions, and 150 appeals stored of 150 expected.
- **Q-8:** 0 reporter IDs or handles, staff IDs, notes or counts found. The scan covered 8 JRN-118/119 bodies
  and 200 notices from the Q-4 rounds.
- **JRN-118, JRN-119:** pass (real report, triage, claim and `hide_profile`).
- **Migration:** on a scratch database, 30 v0 cases were kept intact (each gained only `kind: report` and
  `schema_v: 1`), `open_report_subject` was built, then `open_subject` was dropped, and the ledger record holds
  `replaced`. On preview, 0 cases before and 0 after; the ledger for safety.0011 shows
  `replaced = {index: open_subject, listed_before: true, dropped: true, listed_after: false}`.
- **D-89 ruling 1:** 475 orphan profile records of deleted synthetic owners were removed, 0 left, with 475 more
  audit rows (492 in total with D-88's 17). The 26 with an `identity_deletions` record are kept.
