# Tribe 19 — Reporting and review I

- **Phase version:** phase-19
- **Overall goal:**
  - Any member can **report** a person (and, later, any object) and gets a **neutral receipt** that never reveals whether the target exists or is visible to them.
  - Reports are **triaged asynchronously** into one case per subject, in **severity queues with separate India clocks** (2 h, 3 h, 36 h, 7 d, acknowledgement 24 h). Severe work keeps staff capacity, and a flood of low-priority reports cannot push it back.
  - Staff apply **one versioned, reasoned moderation action** at a time. It cascades to every read surface that exists, it respects stronger restrictions (erasure, legal hold), and no report count ever becomes a verdict on its own.
- **Pocket cards:** `plan/tribe/pockets/tribe-019.md` (CS-133, CS-134, CS-135).
- **Owns:** a new `backend/modules/safety/`, `mobile/src/features/safety/`, and the moderator console screens. `policy` changes only through the shared-contract rule (REQ-137).
- **Starts from:** T18-C1 (released at `b7009f8`), plus the 18w web mirror (`a1efadc`, `ce9c5e0`).
- **Decisions:** D-11 (tooling now, people at Tribe 97), D-16 (AI triage stays **off**), D-63 (block never removes reporting), D-72 (the Tribe 19 choices).
- **India clocks (IT Rules amendment notified 10 Feb 2026, in force 20 Feb 2026):**
  - acknowledge every grievance within 24 h;
  - non-consensual intimate imagery: act within 2 h of the complaint;
  - court order or authorised government notice: act within 3 h (the queue exists now; its verified intake channel is Tribe 20, CS-138);
  - complaints asking for removal of harmful content: 36 h;
  - every other grievance: 7 days.
- **What can be reported today:** only `profile` exists. The kinds `post`, `comment`, `message`, `confession`, `page`, `event` and `file` are representable and refused until they are built.

**Pockets, one commit each, in order:**
- **H1** · housekeeping: mobile `api-use.json` moves the 10 Tribe 18 operations from `unchecked` to `uses` (T18-C1 is now N-1).
- **P1** · CS-133 · Accept a safety report (backend plus Expo report sheet and My reports).
- **P2** · CS-134 · Triage worker, cases, severity queues and clocks (backend plus ops).
- **P3a** · CS-135 · Staff grants, claims, case read and moderation actions (backend).
- **P3b** · CS-135 · Expo moderator console.
- **Then 19w:** a web mirror (its own docs, written before kickoff).

## Functional requirements

### H1 · Contract housekeeping
- REQ-118 [always] The system shall list the 10 Tribe 18 operations (blocks 3, mutes 3, deletion 4) under `uses` in `mobile/src/contract/api-use.json`, and `python -m modules.platform_api.contract check` shall return no findings.

### P1 · Accept a safety report (CS-133)
- REQ-119 [event] When a signed-in member submits a report (`POST /api/v1/reports` with subject kind and handle, category, optional note), the system shall store one report and answer `201` with a neutral receipt `{receipt_id: "rpt_<ULID>", status: "received", received_at}`.
  - The receipt time is the acknowledgement. It is always within the 24 h acknowledgement clock.
  - The report emits an IDs-only `moderation.report_received` v1 event through the T13 outbox.
- REQ-120 [unwanted] If the handle is unknown, erased, closing, hidden by audience, or blocked in either direction, then the system shall answer with a receipt whose shape, status and headers are identical to a real one, and do the same amount of work (no existence oracle).
  - Internally such a report is marked unresolved and never opens a case.
  - **Amended by REQ-155 (D-73).**
- REQ-155 [always] The system shall resolve a report to its subject whenever the handle belongs to a live account, including closing, hidden by audience and blocked in either direction, and mark it unresolved only when the handle is unknown or erased. The receipt stays byte-identical for every case (REQ-120), so this adds no oracle (interpreted: a harasser who blocks the victim first can no longer void the victim's report).
- REQ-121 [always] The system shall keep reporting available whatever the block or mute state is (D-63). The existing `relationships/moderation.can_report` hook is replaced by the `safety` module's check.
- REQ-122 [unwanted] If the same reporter reports the same subject with the same category while their earlier report is still open, then the system shall return the earlier receipt and store nothing new.
- REQ-123 [unwanted] If a request repeats an Idempotency-Key with a different body, then the system shall answer the existing T11 conflict problem and store nothing.
- REQ-124 [unwanted] If a member reports themselves, then the system shall answer `422 report_self`.
- REQ-125 [unwanted] If the subject kind is not built yet, then the system shall answer `422 report_kind_unavailable`.
- REQ-126 [unwanted] If a reporter goes over 20 reports per rolling hour or 60 per rolling day, then the system shall answer `429 report_limit` with `Retry-After` (interpreted: limits chosen by E3).
- REQ-127 [always] The system shall accept a note of 0–500 characters, NFC-trimmed, with control and hidden characters refused (`422`). The note is stored on the report only, never in an event, log or receipt.
- REQ-128 [always] The system shall route `POST /api/v1/reports` through a new `safety` budget class with its own reserved pool, so a report flood can never take capacity from the `priority` or `protected` classes.
- REQ-129 [always] The system shall keep the existing `safety.reporting` flag as registered: on by default, exempt from emergency off, never flag-guarded.
- REQ-130 [event] When a member opens My reports (`GET /api/v1/reports/mine`, cursor paginated), the system shall list only their own receipts with a neutral status: "Received", "In review" or "Reviewed", and the date.
  - It never shows the outcome, the action, other reporters or the subject's state.
- REQ-131 [event] When a member taps Report in Expo, from the More menu on `/u/<handle>` or on a row in Blocked accounts, the system shall open a report sheet: category list, optional note with a character counter, Submit.
  - After Submit it shows "Thanks. We got your report" with the receipt reference, in English and Hindi, with no final punctuation.
  - Profile → My reports lists the receipts.

### P2 · Triage reports by severity and SLA (CS-134)
- REQ-132 [always] The system shall assign severity and the action clock from a versioned category table (`safety_policy v1`) only:

  | Category | Severity | Action clock |
  |---|---|---|
  | `child_safety` | S0 | 2 h (interpreted: same clock as NCII) |
  | `intimate_imagery` (NCII, including morphed or impersonating images) | S0 | 2 h |
  | `legal_order` (not member-selectable; Tribe 20 intake) | L | 3 h |
  | `self_harm`, `violence_threat` | S1 | 24 h (interpreted) |
  | `harassment`, `hate`, `impersonation` | S2 | 36 h |
  | `spam`, `other` | S3 | 7 d |

  Every due time is UTC, computed from the server's `received_at`, stored once, and formatted only at the edge.
- REQ-133 [event] When a `moderation.report_received` event is consumed by the `safety_triage` consumer, the system shall attach the report to the one open case for that subject (create it if none). The case severity becomes the highest of its reports, and its `due_at` becomes the earliest due time of its reports.
  - Every change to a case appends a `safety_case_versions` row and raises the case `rev`.
- REQ-134 [unwanted] If the triage worker is killed after a durable write and before acknowledgement, then the system shall, on replay, add no duplicate link, version, count or case.
- REQ-135 [always] The system shall never let the number of reports, or distinct reporters, change a severity, close a case, or apply any action. Counts are display only. No automated decision becomes a verdict (D-16 stays off).
- REQ-136 [always] The system shall show, per queue (L, S0, S1, S2, S3), the open count, the age of the oldest open case, the count due within 1 h and the count past due, through `ops safety queues` and the staff queue API.

### P3a · Staff, claims and moderation actions (CS-135)
- REQ-137 [always] The system shall add a `moderation_hidden` lifecycle fact to the policy providers, through the shared-contract rule: a stated reason, the impact list (card, preview, avatar grants and media, list filtering) and a regression run of every policy user.
  - While it is set, every non-owner viewer gets the canonical unavailable answer.
  - Erased and closing still dominate it.
- REQ-138 [always] The system shall keep staff grants in `safety_staff`: role `moderator` or `lead`, the lanes they may claim (subset of L, S0–S3), and scope `platform`. Campus and Tribe scopes are representable and refused until campuses exist (Tribe 23).
  - Grants and revocations happen only through `python -m modules.safety.ops staff grant|revoke|list --operator --reason`, audited, IDs only.
  - Every staff request checks the live grant, so a revocation takes effect on the next request.
- REQ-139 [unwanted] If a non-staff member calls any staff route, then the system shall answer the canonical `404`, byte-identical to an unknown route.
- REQ-140 [event] When a staff member asks to claim the next case (`POST /api/v1/safety/claims`), the system shall give the open case with the highest severity among their lanes, then the earliest `due_at`, under a 15-minute claim that they can renew or release.
  - A case has at most one live claim. A coordinated flood of S3 reports never delays the claim of an S0 or L case.
- REQ-141 [event] When the claimant opens the case (`GET /api/v1/safety/cases/{case_id}`), the system shall return: severity, categories with counts, due times, state, rev, the reporters' notes, and the subject's fields and avatar that the member shares beyond Owner (decided inside `policy`).
  - It never returns any reporter's account ID, handle or email, and never an Owner-only field.
  - Every case read writes an IDs-only access row (staff, case, time).
- REQ-142 [event] When the claimant applies an action (`POST /api/v1/safety/cases/{case_id}/actions` with action, reason code, optional staff note, `expected_rev` and the subject's `expected_profile_rev`), the system shall apply exactly one of these with one CAS on the case, append it to the decision log, and emit an IDs-only `moderation.action_applied` v1 event:
  - `dismiss`: no violation; the case closes.
  - `remove_avatar`: revoke the current avatar through the profile and storage public functions; the member may upload a new one.
  - `clear_fields`: clear `headline` or `pronouns`, or reset `display_name` to "Tribe member".
  - `hide_profile`: set `moderation_hidden`.
  - `unhide_profile`: lift it (`lead` only).
  - `escalate`: move the case to the L or S0 lane with a reason; it stays open.
- REQ-143 [unwanted] If `expected_rev` or `expected_profile_rev` is stale (another moderator acted, or the author edited the profile), then the system shall answer `409 case_changed` or `409 subject_changed`, apply nothing, and keep the claim.
- REQ-144 [unwanted] If an action would restore visibility that an erasure, a closing account or a legal hold restricts, then the system shall refuse it with `409 restricted_by_policy`. Restrictive actions always apply.
- REQ-145 [always] The system shall refuse every read grant, cached card or ETag created before a restrictive action at its next use, so new grants always use the effective state.
- REQ-146 [always] The system shall record every action as its own decision-log row: staff, action, reason code, case rev, subject rev and UTC time. Two concurrent actions can never merge into one row or both apply.
- REQ-147 [event] When a case closes, the system shall change every linked reporter's receipt status to "Reviewed".
- REQ-148 [always] The system shall gate the triage worker on `safety.triage` and the staff routes on `safety.console`, both on in preview and off in production (interpreted: reporting itself stays always on, REQ-129).

### P3b · Expo moderator console (CS-135)
- REQ-149 [event] When a staff member opens Profile → Moderation (the row shows only when `GET /api/v1/safety/staff/me` answers 200), the system shall show the five queues with open count, oldest-case age, due-soon and past-due counts, and a "Claim next" button.
- REQ-150 [event] When the staff member claims a case, the system shall show the case screen: severity, a live countdown to `due_at`, categories with counts, notes, the subject snapshot and the actions with a reason picker and a confirm step.
  - Release returns the case to its queue.
- REQ-151 [unwanted] If an action gets `409 case_changed`, `409 subject_changed` or `409 restricted_by_policy`, then the system shall show the matching message and reload the case without losing the chosen reason.
- REQ-152 [unwanted] If there is nothing to claim, then the system shall show "Nothing waiting in your queues".

### Boundaries
- REQ-153 [always] The system shall change only:
  - `backend/modules/safety/` (new), the `policy` provider change in REQ-137, the replaced hook in `relationships/moderation.py`, the profile and storage public functions the actions call, and the registries, contracts, migrations and budgets they need;
  - `mobile/src/features/safety/`, the Report entry points on the card and Blocked rows, Profile → My reports and Profile → Moderation;
  - `backend/tests/` and `docs/`.
- REQ-154 [always] The system shall leave sign-in, sessions, profiles, block, mute, deletion, storage and the events framework behaving exactly as before, apart from the documented `moderation_hidden` effect.

## Quality requirements
```
Q-1  Tag: Speed.ReportReceipt
     Scale: p95 ms for POST /api/v1/reports, warm, on preview
     Meter: 500 sequential plus 50 concurrent, cold and warm reported separately
     Must: 400
     Plan: 150
Q-2  Tag: Privacy.ReportOracle
     Scale: byte differences between receipts for a real, unknown, erased, hidden and blocked target (ignoring receipt_id and received_at), plus p95 time difference
     Meter: 200 receipts per kind
     Must: 0 bytes, under 20 ms p95 difference
     Plan: 0 bytes, under 5 ms
Q-3  Tag: Correctness.NoDuplicateCases
     Scale: extra reports or cases after identical retries, a mismatched retry, two overlaps near the commit boundary and a replay
     Meter: 200 rounds
     Must: 0
     Plan: 0
Q-4  Tag: Privacy.ReporterIdentity
     Scale: reporter account IDs, handles or emails found in any staff or subject response, event, log or export
     Meter: scan after the full suite
     Must: 0
     Plan: 0
Q-5  Tag: Fairness.SevereCapacity
     Scale: S0 and L cases claimed before any S3 case while 5,000 S3 reports from 500 reporters are queued
     Meter: 3 runs
     Must: 100%
     Plan: 100%
Q-6  Tag: Correctness.TriageReplay
     Scale: duplicate links, versions or counts after kill -9 between durable write and acknowledgement
     Meter: every write point, 20 kills each
     Must: 0
     Plan: 0
Q-7  Tag: Correctness.ActionRace
     Scale: actions applied twice, or applied to a changed subject, under two moderators plus an author edit
     Meter: 200 races
     Must: 0
     Plan: 0
Q-8  Tag: Privacy.PostActionAccess
     Scale: fields or bytes served through a grant, ETag or card cached before hide_profile or remove_avatar
     Meter: 200 races
     Must: 0
     Plan: 0
Q-9  Tag: Correctness.Clocks
     Scale: due_at values different from received_at plus the table clock, in UTC
     Meter: every category, plus escalation to a stricter clock
     Must: 0
     Plan: 0
Q-10 Tag: Isolation.ProtectedUnderFlood
     Scale: priority-lane p95 ms while reports flood at the safety class cap
     Meter: existing T11 priority meter
     Must: the existing T11 Must, unchanged
     Plan: within 10% of the unflooded baseline
Q-11 Tag: Usability.Console
     Scale: queues shown without open count and oldest-case age
     Meter: Expo screenshots plus API
     Must: 0
     Plan: 0
```
