"""Safety cases: triage of reports by severity and SLA (Tribe 19 P2, CS-134; REQ-132-REQ-136; D-72, D-73).

The owner of `safety_cases` and `safety_case_versions`. The `safety_triage` consumer
(`platform_events/safety_triage.py`) calls `apply` once per `moderation.report_received` event. Everything here is
idempotent, so a replay after a kill at any write point adds nothing (REQ-134, Q-6).

- **One open report case per subject (REQ-133):** the partial unique index `open_report_subject` (safety.0011, which
  replaced safety.0004's `open_subject` in T20 P2a2-1 so appeal cases stay outside it) settles a race to open it. The case `_id` is `case_<ULID>`.
- **Severity and clock (REQ-132):** from `safety_policy v1` only. The case severity is the highest of its reports
  (S0, then L, then S1, S2, S3), and `due_at` is the earliest of `received_at + clock`, in UTC, from the server's
  `received_at`. Both are stored once and formatted only at the edge.
- **Writes, in order** (each is a crash point for the Q-6 proofs):
  1. `case_create`: insert the open case at `rev` 0 with no reports. A replay finds it and reuses it.
  2. `case_attach`: one compare-and-set on the case (`rev` as read, the report not yet in `links`). It raises the
     severity and lowers `due_at` as needed, increments `rev`, `report_count` and `reporters`, and records
     `links.<report_id> = {rev, severity, due_at}`, the case state this report produced.
  3. `version`: insert `safety_case_versions` `<case_id>#<rev>` from that link entry. The `_id` is
     deterministic, so a replayed append is a duplicate-key no-op. The collection is append-only.
  4. `report_link`: a compare-and-set on the report (`case_id` unset, then set).
  A replay finds the report in `links` and only finishes steps 3 and 4.
- **Unresolved reports (D-73):** an unknown or erased subject touches no case. `apply` writes nothing for them.
- **Counts are display only (REQ-135):** `report_count` and `reporters` never change a severity or a due time. Nothing
  here closes a case or applies an action (D-16 stays off).
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from modules.identity.accounts import ulid

from . import policy
from .store import REPORTS

CASES, VERSIONS = "safety_cases", "safety_case_versions"
CRASH_POINTS = ("case_create", "case_attach", "version", "report_link")
RANK = {s: i for i, s in enumerate(policy.SEVERITY_ORDER)}  # 0 is the most severe


def OPEN_REPORT_CASE(subject: str) -> dict:  # noqa: N802
    """T20 P2a2-1: the subject's open report case. An appeal case (`kind: appeal`, lane A) is never one; a case
    stored before safety.0010 has no `kind` and is a report case."""
    return {"subject": subject, "open": True, "kind": {"$nin": ["appeal", "legal", "signal"]}}  # T21 P1: nor a signal  # T20 P3a-1: nor a legal case


def clock() -> datetime:
    return datetime.now(timezone.utc)


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


async def _hook(hooks, point: str) -> None:
    fn = (hooks or {}).get(point)
    if fn:
        r = fn()
        if asyncio.iscoroutine(r):
            await r


async def _open_case(d, subject: str, hooks) -> dict:
    cur = await d[CASES].find_one(OPEN_REPORT_CASE(subject))
    if cur:
        return cur
    now = clock()
    doc = {"_id": "case_" + ulid(int(now.timestamp() * 1000)), "kind": "report", "schema_v": 1, "subject": subject,
           "open": True, "state": "open",
           "severity": None, "due_at": None, "rev": 0, "report_count": 0, "reporters": [], "links": {},
           "policy": policy.VERSION, "created_at": now}
    try:
        await d[CASES].insert_one(doc)
    except DuplicateKeyError:  # another attempt opened it first: one open case per subject
        return await d[CASES].find_one(OPEN_REPORT_CASE(subject))
    await _hook(hooks, "case_create")
    return doc


async def open_signal_case(d, subject: str, signal_id: str) -> str:
    """T21 P1 (REQ-192): one S2 review case per sustained abuse signal (deterministic ID). It is reviewed like any
    case and never restricts by itself (REQ-135, D-16)."""
    import hashlib  # noqa: PLC0415
    now = clock()
    cid = "case_sig_" + hashlib.sha256(signal_id.encode()).hexdigest()[:24]
    try:
        await d[CASES].insert_one({"_id": cid, "kind": "signal", "schema_v": 1, "subject": subject, "open": True,
                                   "state": "open", "severity": "S2", "due_at": now + timedelta(hours=36), "rev": 1,
                                   "report_count": 0, "reporters": [], "links": {}, "policy": policy.VERSION,
                                   "created_at": now, "first_received_at": now, "signal": signal_id})
    except DuplicateKeyError:
        pass
    return cid


async def _attach(d, case: dict, r: dict, hooks) -> dict:
    """The compare-and-set that adds this report to the case. Returns the case after it (with the link entry)."""
    sev, clk = policy.TABLE[r["category"]]
    due = _utc(r["received_at"]) + clk
    for _ in range(50):
        if r["_id"] in (case.get("links") or {}):
            return case
        new_sev = sev if case["severity"] is None or RANK[sev] < RANK[case["severity"]] else case["severity"]
        new_due = due if case["due_at"] is None or due < _utc(case["due_at"]) else _utc(case["due_at"])
        rev = case["rev"] + 1
        upd = {"$set": {"severity": new_sev, "due_at": new_due, "updated_at": clock(),
                        f"links.{r['_id']}": {"rev": rev, "severity": new_sev, "due_at": new_due,
                                              "report_severity": sev, "report_due_at": due}},
               "$inc": {"rev": 1, "report_count": 1}, "$addToSet": {"reporters": r["reporter"]},
               "$min": {"first_received_at": _utc(r["received_at"])}}  # D-74: the oldest age counts from here
        got = await d[CASES].find_one_and_update(
            {"_id": case["_id"], "rev": case["rev"], f"links.{r['_id']}": {"$exists": False}}, upd,
            return_document=ReturnDocument.AFTER)
        if got:
            await _hook(hooks, "case_attach")
            return got
        case = await d[CASES].find_one({"_id": case["_id"]})  # another report moved the rev: read and retry
    raise RuntimeError("triage: too much contention on one case")


async def _version(d, case: dict, rid: str, hooks) -> None:
    link = case["links"][rid]
    try:
        await d[VERSIONS].insert_one({"_id": f"{case['_id']}#{link['rev']}", "case_id": case["_id"],
                                      "rev": link["rev"], "report_id": rid, "change": "report_attached",
                                      "severity": link["severity"], "due_at": link["due_at"],
                                      "policy": policy.VERSION, "at": clock()})
    except DuplicateKeyError:
        return  # a replay: this version is already appended
    await _hook(hooks, "version")


async def apply(d, report_id: str, *, hooks: dict | None = None) -> str:
    """Triage one report. Returns `attached`, `already` (a replay found it linked), `unresolved` (no case write) or
    `missing` (no such report: a semantic failure for the DLQ)."""
    r = await d[REPORTS].find_one({"_id": report_id}, {"note": 0, "pending_events": 0})
    if r is None:
        return "missing"
    if not r.get("resolved"):
        return "unresolved"
    if r.get("case_id"):
        case = await d[CASES].find_one({"_id": r["case_id"]}, {f"links.{report_id}": 1})
        if not case or report_id not in (case.get("links") or {}):
            return "missing"  # the linked case is gone (a manual cleanup): a semantic failure for the DLQ
        await _version(d, case, report_id, hooks)  # finish an append a kill interrupted
        return "already"
    case = await d[CASES].find_one({"subject": r["subject"], "links." + report_id: {"$exists": True}},
                                   {f"links.{report_id}": 1})
    already = case is not None
    if case is None:
        case = await _attach(d, await _open_case(d, r["subject"], hooks), r, hooks)
    await _version(d, case, report_id, hooks)
    linked = await d[REPORTS].update_one({"_id": report_id, "case_id": {"$exists": False}},
                                         {"$set": {"case_id": case["_id"]}})
    if linked.modified_count:
        await _hook(hooks, "report_link")
    return "already" if already and not linked.modified_count else "attached"


async def queues(d, now: datetime | None = None) -> dict:
    """REQ-136: per queue, the open count, the oldest open case's age (seconds, from its earliest report's
    `received_at`, D-74), the count due within 1 h and the
    count past due. IDs and counts only. The service function behind `ops safety queues` and, from P3a, the staff
    queue API."""
    now = now or clock()
    out = {q: {"open": 0, "oldest_age_s": None, "due_within_1h": 0, "past_due": 0, "escalated_p50": 0,
               "escalated_p80": 0} for q in policy.QUEUES}  # T20 P3a-2: open cases the watcher escalated
    pipeline = [{"$match": {"open": True, "severity": {"$in": list(policy.QUEUES)}}},
                {"$group": {"_id": "$severity", "open": {"$sum": 1},
                            "oldest": {"$min": {"$ifNull": ["$first_received_at", "$created_at"]}},  # D-74
                            "soon": {"$sum": {"$cond": [{"$and": [{"$gt": ["$due_at", now]},
                                                                  {"$lte": ["$due_at", now + timedelta(hours=1)]}]},
                                                        1, 0]}},
                            "past": {"$sum": {"$cond": [{"$lte": ["$due_at", now]}, 1, 0]}},
                            "p50": {"$sum": {"$cond": [{"$ifNull": ["$escalations.p50", False]}, 1, 0]}},
                            "p80": {"$sum": {"$cond": [{"$ifNull": ["$escalations.p80", False]}, 1, 0]}}}}]
    async for g in d[CASES].aggregate(pipeline):
        out[g["_id"]] = {"open": g["open"], "oldest_age_s": int((now - _utc(g["oldest"])).total_seconds()),
                         "due_within_1h": g["soon"], "past_due": g["past"], "escalated_p50": g["p50"],
                         "escalated_p80": g["p80"]}
    return out
