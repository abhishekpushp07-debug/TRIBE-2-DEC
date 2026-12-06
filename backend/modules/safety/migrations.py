"""safety: schema migrations (Tribe 19 P1, CS-133).

- `safety_reports`: one document per report, `_id` `rpt_<ULID>`. It holds the reporter, the subject (an account
  ID, or for an unresolvable target an opaque `h:` key), the kind, the category, the NFC note, `resolved`, `open`,
  `state` and `received_at`. A report about an unknown, erased, closing, hidden or blocked target is stored
  `resolved: false` and never opens a case (D-72; D-73: only unknown or erased). Opaque IDs only, until erasure
  reconciliation (Tribe 22).
- `safety_cases` (P2, CS-134): one open case per subject, `_id` `case_<ULID>`: severity, `due_at`, `rev`, display
  counts and the report links (`cases.py`). `safety_case_versions`: append-only, `<case_id>#<rev>`.
  T20 P2a2-1 (schema_v 1): `kind` is `report` or `appeal`; an appeal case (`apl_<decision>`, lane A) is `appeals.py`.
- `safety_staff` (P3a-1, CS-135): one grant per staff account (`_id` = account). `safety_access`: one IDs-only row
  per case read (staff, case, time), by case.
"""
from __future__ import annotations

from modules.platform_schema.spec import Field, Index, Migration, upgrade

COLLECTIONS = ("safety_reports", "safety_cases", "safety_case_versions", "safety_staff", "safety_access",
               "safety_decisions", "safety_hidden")
CURRENT = {**dict.fromkeys(COLLECTIONS, 0), "safety_cases": 1}


def _case_v0_to_v1(doc: dict) -> dict:
    """T20 P2a2-1: every case stored before appeals is a report case."""
    return {**doc, "kind": doc.get("kind") or "report"}


UPGRADES: dict[str, dict] = {**{c: {} for c in COLLECTIONS}, "safety_cases": {0: _case_v0_to_v1}}
# The same lift as one atomic update from the current document: a `kind` a live writer set always stays.
CASE_V1_PIPELINE = ({"$set": {"kind": {"$ifNull": ["$kind", "report"]}, "schema_v": 1}},)

MIGRATIONS = (
    # REQ-119: the events relay reads reports with pending events (relay.SOURCES)
    Migration(id="safety.0001_index_reports_pending_events", kind="index", collection="safety_reports",
              description="the events relay: reports with pending events",
              index=Index(keys=(("pending_events.event_id", 1),), options={"name": "pending_events", "sparse": True}),
              probe={"filter": {"pending_events.event_id": {"$exists": True}}, "sort": {"_id": 1}, "limit": 200,
                     "projection": {"_id": 1, "pending_events": 1}}),
    # REQ-122 (Q-3): one open report per reporter, subject and category, so a race stores at most one
    Migration(id="safety.0002_index_reports_open_dedupe", kind="index", collection="safety_reports",
              description="report dedupe: one open report per reporter, subject and category",
              index=Index(keys=(("reporter", 1), ("subject", 1), ("category", 1)),
                          options={"name": "open_dedupe", "unique": True, "partialFilterExpression": {"open": True}}),
              probe={"filter": {"reporter": "$hot", "open": True}, "hot": "reporter", "sort": {"_id": 1}, "limit": 1,
                     "projection": {"_id": 1}}),
    # REQ-125/124: my reports, newest first, and the rolling-window limits
    Migration(id="safety.0003_index_reports_by_reporter", kind="index", collection="safety_reports",
              description="my reports and the report limits: a reporter's reports by time",
              index=Index(keys=(("reporter", 1), ("_id", -1)), options={"name": "by_reporter"}),
              probe={"filter": {"reporter": "$hot"}, "hot": "reporter", "sort": {"_id": -1}, "limit": 50,
                     "projection": {"_id": 1}}),
    # REQ-133: one open case per subject, so a race opens at most one
    Migration(id="safety.0004_index_cases_open_subject", kind="index", collection="safety_cases",
              description="triage: one open case per subject",
              index=Index(keys=(("subject", 1),), options={"name": "open_subject", "unique": True,
                                                           "partialFilterExpression": {"open": True}}),
              probe={"filter": {"subject": "$hot", "open": True}, "hot": "subject", "sort": {"_id": 1}, "limit": 1,
                     "projection": {"_id": 1}}),
    # REQ-136: the queue view, open cases by severity and due time
    Migration(id="safety.0005_index_cases_queue", kind="index", collection="safety_cases",
              description="the queue view: open cases by severity and due time",
              index=Index(keys=(("open", 1), ("severity", 1), ("due_at", 1)), options={"name": "queue"}),
              probe={"filter": {"open": True, "severity": "S0"}, "sort": {"due_at": 1}, "limit": 50,
                     "projection": {"_id": 1}}),
    # REQ-141: the case-read access rows, by case
    Migration(id="safety.0006_index_access_case", kind="index", collection="safety_access",
              description="case-read access rows by case and time",
              index=Index(keys=(("case_id", 1), ("at", 1)), options={"name": "case_at"}),
              probe={"filter": {"case_id": "$hot"}, "hot": "case_id", "sort": {"at": 1}, "limit": 50,
                     "projection": {"_id": 1}}),
    # T19 P3a-2: safety_cases carries moderation.action_applied, so the relay needs its pending_events index
    Migration(id="safety.0007_index_cases_pending_events", kind="index", collection="safety_cases",
              description="outbox relay: cases with unrelayed events",
              index=Index(keys=(("pending_events.event_id", 1),), options={"name": "pending_events", "sparse": True}),
              probe={"filter": {"pending_events.event_id": {"$exists": True}}, "sort": {"_id": 1}, "limit": 200,
                     "projection": {"_id": 1, "pending_events": 1}}),
    # T19 P3a-R1 (D-77): the reconciler's scan of prepared action intents (oldest first); idle it is an empty read
    Migration(id="safety.0008_index_decisions_prepared", kind="index", collection="safety_decisions",
              description="moderation-action reconciler: prepared intents by age",
              index=Index(keys=(("state", 1), ("at", 1)),
                          options={"name": "prepared_by_age", "partialFilterExpression": {"state": "prepared"}}),
              probe={"filter": {"state": "prepared"}, "sort": {"at": 1}, "limit": 200, "projection": {"_id": 1}}),
    # T20 P2a2-1 (REQ-167; D-89): appeal cases live in safety_cases as `kind: appeal` (lane A), so the one-open-case
    # rule narrows to report cases. Expand, backfill `kind: report` onto every older case, build the narrowed index,
    # and only then drop `open_subject`; the index ledger record holds both the build and the drop.
    Migration(id="safety.0009_expand_cases_kind", kind="expand", collection="safety_cases", v_from=0, v_to=1,
              description="cases carry kind (report or appeal) and schema_v",
              adds=(Field("schema_v", "int", 0), Field("kind", "string", "report"))),
    Migration(id="safety.0010_backfill_cases_kind", kind="backfill", collection="safety_cases", v_from=0, v_to=1,
              description="every older case is a report case; live writes win", compute=CASE_V1_PIPELINE),
    Migration(id="safety.0011_index_cases_open_report_subject", kind="index", collection="safety_cases",
              description="triage: one open report case per subject (appeal cases outside it); replaces open_subject",
              index=Index(keys=(("subject", 1),), options={"name": "open_report_subject", "unique": True,
                                                           "partialFilterExpression": {"open": True, "kind": "report"}}),
              replaces="open_subject",
              probe={"filter": {"subject": "$hot", "open": True, "kind": "report"}, "hot": "subject",
                     "sort": {"_id": 1}, "limit": 1, "projection": {"_id": 1}}),
    # T20 P2a2-1 (REQ-166): my notices, a subject's decisions newest first
    Migration(id="safety.0012_index_decisions_by_subject", kind="index", collection="safety_decisions",
              description="my notices: a subject's decisions by time",
              index=Index(keys=(("subject", 1), ("at", -1), ("_id", -1)), options={"name": "by_subject"}),
              probe={"filter": {"subject": "$hot", "state": "applied"}, "hot": "subject", "sort": {"at": -1, "_id": -1},
                     "limit": 51, "projection": {"_id": 1}}),
)


def built_indexes() -> list[tuple[str, list, dict]]:
    """The indexes as the schema runner leaves them, in order: each index migration's, without one a later migration
    replaces. Test fixtures build exactly these."""
    gone = {m.replaces for m in MIGRATIONS if m.replaces}
    return [(m.collection, list(m.index.keys), dict(m.index.options)) for m in MIGRATIONS
            if m.index is not None and m.index.options["name"] not in gone]


def replaced_indexes() -> list[tuple[str, str]]:
    """(collection, index name) of every index a later migration replaced: a reused test database drops them."""
    return [(m.collection, m.replaces) for m in MIGRATIONS if m.replaces]


def read(collection: str, doc: dict | None) -> dict | None:
    return None if doc is None else upgrade(doc, UPGRADES[collection], CURRENT[collection])
