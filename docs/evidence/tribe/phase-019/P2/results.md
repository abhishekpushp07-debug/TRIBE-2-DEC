# Tribe 19 · P2: triage reports by severity and SLA (CS-134; REQ-132-REQ-136; JRN-98-JRN-101; D-72, D-73)

## Built
- **`backend/modules/safety/cases.py`** owns `safety_cases` and `safety_case_versions`.
  - One open case per subject. The partial unique index `open_subject` (`safety.0004`) settles races.
  - Case IDs are `case_<ULID>`, and every case has a `rev`.
  - **Severity** is the most severe of the case's reports, in the order S0 > L > S1 > S2 > S3.
  - **`due_at`** is the earliest of `received_at + clock` over the reports. It is computed in UTC from the server
    `received_at`, using `safety_policy v1` only.
  - **Writes and their crash points**, in order:
    1. `case_create`
    2. `case_attach`: a compare-and-set on `rev`, with the report not yet in `links`. It records
       `links.<rpt> = {rev, severity, due_at}`.
    3. `version`: an append-only `<case>#<rev>` row taken from that link entry. A replay becomes a duplicate-key
       no-op.
    4. `report_link`: a compare-and-set, `case_id` unset → set.
  - A replay finds the report in `links` and only finishes steps 3 and 4.
  - **Unresolved reports** (unknown or erased, per D-73) touch no case.
  - **Counts are display only:** `report_count` and `reporters` never change severity or `due_at`. Nothing closes a
    case or acts automatically.
  - **`cases.queues(d, now)`** is the service function P3a will expose. For L, S0, S1, S2 and S3 it returns the open
    count, the oldest open age in seconds, the count due within 1 h and the count past due. It returns counts only.
- **`python -m modules.safety.ops queues --operator … --reason …`:** runs the same function. Every call writes an
  `identity_audit` row `safety_ops:queues` with the operator and reason. It refuses (exit 2) without a reason of at
  least 8 characters.
- **The `safety_triage` consumer (`platform_events/safety_triage.py`)** is modelled on `security_state`:
  - receipts `safety_triage:<event>` published under the lease fence;
  - the kind pause and the scoped pause `safety_triage@v1`;
  - DLQ semantic failures (`unknown_type`, `bad_shape`, `missing_entity`) and the `schema_refused` hold;
  - a crash CLI, `--crash-at <point>`, which only runs against test databases.
- **Framework wiring:**
  - `relay.SUBSCRIPTIONS` and `OPTIONAL`.
  - The event's `consumers={"safety_triage": (1,)}` and `CONSUMER_CLASSES` (`ids_only`).
  - The gate's `accepts` map.
  - `leases.KINDS["safety_triage"] = 1`.
  - `ops` `SCOPE_RE`.
  - Replay now runs the run's own consumer: `replay.apply` and its shed loop called `security_notice`'s `handle`
    whatever the run's consumer was.
  - A worker `triage_step` beside `projection_step`: it yields to notices, and while idle it only reads.
- **Flag `safety.triage`** (standard risk, audience test, server-only). `REGISTRY_VERSION` goes 15 → 16.
  - It is on in preview through the audited CLI: `flags set safety.triage --scope environment --match preview
    --value on`, operator `E1-T19-P2`.
  - It is off in production, which has no rule.
  - The relay adds the `todo` only while the flag is on, so there is no false pending alarm while it is off.
- **Migrations:** `safety.0004` (open_subject) and `safety.0005` (queue: open, severity, due_at). The ledger count
  goes 35 → 37.

## Measured (`measure.json`)
- **Q-6** (in-process kill at each write point, 20 each; in `test_q6_jrn100_kill_at_every_write_point_20_times_zero_duplicates`):
  - The six points `claimed`, `case_create`, `case_attach`, `version`, `report_link` and `applied` each got **20
    kills**.
  - Over 120 reports: **0 duplicate cases, 0 duplicate links, 0 duplicate versions and 0 count mismatches**. Every
    case has `rev == links == report_count == versions`.
  - A **real SIGKILL** of the consumer process (`--crash-at`, exit -9) was also run once after each of the four
    durable writes. The resumed state is identical.
- **Q-9, clocks** (`test_jrn101_q9_…`):
  - All 10 categories, `legal_order` (L, 3 h) included, give an exact `due_at = received_at + clock`, and every
    stored datetime carries its UTC offset.
  - Escalating spam → harassment → self_harm → child_safety → other gives S3 7 d → S2 36 h → S1 24 h → S0 2 h → S0.
    The last, laxer report changes nothing.
  - **Wrong due_at: 0** (Must 0).
  - The queue view now and 2 h 30 m later shows S0 past due 3 and L due within 1 h 1.
- **Q-5, the queue part, and JRN-99:** 5,000 S3 reports from 500 reporters (1,000 subjects × 5) plus 3 S0 reports,
  one of them on a flooded subject, run through the real relay and consumer in **34.0 s** (`load_isolated`).
  - Queues: **S0 open 3, S3 open 999**, L, S1 and S2 open 0.
  - Every S0 is due before any S3.
  - S3 cases with 5 reports are still S3: counts changed no severity.
  - 0 cases were closed or actioned automatically.
  - The claim order itself is P3a.
- **Idle:** a 6 s worker run with the triage flag on and no reports leaves every collection's count unchanged and
  takes no `safety_triage` lease (`load_isolated`).
- **Pause, scoped hold, DLQ, replay:**
  - The kind pause and the `safety_triage@v1` hold take nothing.
  - A deleted report goes to the DLQ as `missing_entity`. Requeueing it parks it again; discarding it leaves 0 open.
  - A replay of a lost receipt re-delivers it with `would_apply` 1, and adds no case write, version or count.
- **Preview smoke:** a real `POST /api/v1/reports` (intimate_imagery) on preview produced an S0 case at rev 1 within
  2 s through the live worker. The synthetic accounts, the report, the case and the version were then removed.
- **Tester** (`test_reports/iteration_18.json`, backend only, no email codes): the P2 test file passes 9/9.
  - Live on preview: spam then child_safety gave one S0 case at rev 2 with 2 versions and `due_at = received_at +
    2 h`. An unknown handle gave the same 201 shape and no case. The ops queues view showed counts only, and a
    short reason exits 2. Preview was clean afterwards, and the tester removed its data.
  - It found three minor issues, all fixed in this commit:
    - `ops status` `pending.outbox_open` now also lists `safety_triage`;
    - a report linked to a case that someone removed by hand now goes to the DLQ as `missing_entity`, where before
      it raised (there is a new assertion for this);
    - the `safety/ops.py` docstring now says that only accepted calls are audited.

## Tests
`backend/tests/test_t19_p2_triage.py` has 9 tests, 2 of them `load_isolated`.
- The helpers run each test on **one** loop and one Mongo client. The first full run opened a client per call and
  exhausted ephemeral ports ("Cannot assign requested address"), which broke unrelated tests.

Pins updated:
- the `REGISTRY_VERSION` pin, now 16 (`test_t13_p1_outbox`);
- the lease slots and pause maps (`test_t13_p3_leases`, `e1 t13_jrn2`, `e1 t13_jrn8`);
- the ledger, now 37;
- the consumer map for `moderation.*` (`test_t15_p1_contracts`);
- the preview-on flag set (`test_tribe5_flags_api`), which now includes `safety.triage`.

## Checks on the final tree
- **Full suite:** **945 passed, 6 skipped** (936 + 9).
- **Contract check:** findings `[]`. **Events gate:** `True []`, and `events.json` was re-snapshotted.
  **Policy gate:** `[]`.
- **Read-only harness:** exit 0, hygiene clean (561 files).
- **An intermediate full run** had 2 failures:
  - the flags pin above, since fixed;
  - `e1 t13_jrn9` log privacy, which counted one public IP in the shared live supervisor log. It could not be
    reproduced afterwards: the log window has no global IP, and the test passed alone. The final run is clean.
- **Preview after the tests:**
  - every worker unpaused, scopes `{}`;
  - storage breaker auto and closed;
  - DLQ open 0, pending 0;
  - `safety.triage` on.
- **Evidence:** the phase-018 and P1a `measure.json` files the suite rewrote were restored.
