"""Notices and appeals, the subject's side (Tribe 20 P2a2-1, CS-137; REQ-166-REQ-169, REQ-173; JRN-118, JRN-119;
Q-4, Q-8; D-89).

- **Notices (REQ-166):** every `applied` restrictive decision about the caller (`policy.RESTRICTIVE`), newest first:
  the action, the reason code, the decision time, `appeal_window_ends_at` (decision time + 14 days, UTC) and the
  appeal status. Only those decision fields are ever read: never the staff, a note, the evidence, a report, a
  reporter or a count (Q-8).
- **Appeal (REQ-167-REQ-169):** the appeal *is* a case: `safety_cases` `kind: appeal`, `_id` `apl_<decision>` (one
  per decision, deterministic, so overlapping requests store one), lane `A` (`severity: A`), `due_at` = received
  + 7 days. Creating it sets `appeal_lock` on the original case, and `actions.apply` takes no new action on a locked
  case. `excluded_staff` lists the original decider and every staff ID that decided, read or holds a claim on the
  original case; claim next never hands the appeal to one of them (the decide side is P2a2-2).
- **Order of checks (D-89 ruling 2), by the server's `received_at`, client time ignored:**
  1. not the subject, unknown, not applied or not restrictive: the canonical 404 (the route);
  2. the statement: NFC, trimmed, 0-1,000 characters, no control or hidden character (else 422);
  3. an appeal already accepted under this Idempotency-Key (hashed, kept on the appeal case, so it outlives the
     24 h T11 record): that appeal, even after the window closes (REQ-168);
  4. window closed (`received_at >= appeal_window_ends_at`): `409 appeal_window_closed`;
  5. an appeal under another key, inside the window: that appeal (REQ-169); this key is added to it;
  6. otherwise the appeal case is created (201).
  The T11 middleware answers a same-key replay inside 24 h with the sealed first answer and a mismatched body with
  `409 idempotency_conflict`.
- **Status (REQ-173):** `submitted`, `in_review` (first claimed), `upheld` or `reversed` (P2a2-2 sets
  `appeal_outcome` and `decided_at`), each with its date. Never the reviewer, the statement back or anything else.
- **No event (D-89):** no consumer reacts to an appeal being received (triage is report-only; the lane A queue reads
  the cases), so `moderation.appeal_received` is not emitted.
"""
from __future__ import annotations

import hashlib
from datetime import UTC, datetime

from pymongo.errors import DuplicateKeyError

from . import policy
from .cases import CASES
from .store import Refused as NoteRefused
from .store import clean_note

DECISIONS, ACCESS = "safety_decisions", "safety_access"
NOTICE_FIELDS = {"_id": 1, "action": 1, "reason_code": 1, "at": 1}
STATUS_FIELDS = {"_id": 1, "received_at": 1, "first_claimed_at": 1, "appeal_outcome": 1, "decided_at": 1, "keys": 1}
OUTCOMES = ("upheld", "reversed")


class Refused(Exception):
    def __init__(self, status: int, code: str):
        super().__init__(code)
        self.status, self.code = status, code


def clock() -> datetime:
    return datetime.now(UTC)


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=UTC)


def appeal_id(decision_id: str) -> str:
    return "apl_" + decision_id.removeprefix("dec_")


def key_hash(key: str) -> str:
    return hashlib.sha256(f"safety.appeal\x1f{key}".encode()).hexdigest()[:32]


def window_ends(decided_at: datetime) -> datetime:
    return _utc(decided_at) + policy.APPEAL_WINDOW


def statement(text: str | None) -> str:
    try:
        return clean_note(text, policy.STATEMENT_MAX)
    except NoteRefused as e:
        raise Refused(422, e.code.replace("report_note", "statement")) from None


def status(case: dict | None) -> dict | None:
    if case is None:
        return None
    outcome = case.get("appeal_outcome") if case.get("appeal_outcome") in OUTCOMES else None
    return {"appeal_id": case["_id"],
            "status": outcome or ("in_review" if case.get("first_claimed_at") else "submitted"),
            "submitted_at": _utc(case["received_at"]),
            "in_review_at": _utc(case["first_claimed_at"]) if case.get("first_claimed_at") else None,
            "decided_at": _utc(case["decided_at"]) if outcome and case.get("decided_at") else None}


def _restrictive(subject: str) -> dict:
    return {"subject": subject, "state": "applied", "action": {"$in": list(policy.RESTRICTIVE)}}


async def notices(d, subject: str, after: list | None, limit: int) -> list[dict]:
    flt = _restrictive(subject)
    if after:
        at = datetime.fromisoformat(after[0])
        flt["$or"] = [{"at": {"$lt": at}}, {"at": at, "_id": {"$lt": after[1]}}]
    rows = [r async for r in d[DECISIONS].find(flt, NOTICE_FIELDS).sort([("at", -1), ("_id", -1)]).limit(limit)]
    ids = [appeal_id(r["_id"]) for r in rows]
    got = {c["_id"]: c async for c in d[CASES].find({"_id": {"$in": ids}, "kind": "appeal"}, STATUS_FIELDS)} if ids \
        else {}
    from modules import trust  # noqa: PLC0415 - T21 P1 (REQ-193): a restriction's capability, until and state
    views = {r["_id"]: await trust.view(r["_id"]) for r in rows if r["action"] == "restrict_account"}
    return [{"decision_id": r["_id"], "action": r["action"], "reason_code": r["reason_code"],
             "decided_at": _utc(r["at"]), "appeal_window_ends_at": window_ends(r["at"]),
             "appeal": status(got.get(appeal_id(r["_id"]))),
             **({"restriction": views[r["_id"]]} if r["_id"] in views else {})} for r in rows]


async def is_restriction(d, decision_id: str) -> bool:
    """T21 P1: an applied `restrict_account` decision (its own appeal is never blocked by `safety.appeal`)."""
    return await d[DECISIONS].find_one({"_id": decision_id, "state": "applied", "action": "restrict_account"},
                                       {"_id": 1}) is not None


async def _excluded(d, D: dict) -> tuple[list[str], dict | None]:
    """The original decider and every staff ID that decided, read or claims the original case (REQ-170)."""
    cid = D["case_id"]
    ids = {D["staff"]}
    ids |= {x["staff"] async for x in d[DECISIONS].find({"case_id": cid}, {"staff": 1})}
    ids |= {x["staff"] async for x in d[ACCESS].find({"case_id": cid}, {"staff": 1})}
    orig = await d[CASES].find_one({"_id": cid}, {"claim": 1, "locality": 1})
    if ((orig or {}).get("claim") or {}).get("by"):
        ids.add(orig["claim"]["by"])
    return sorted(ids), orig


async def _lock(d, D: dict, aid: str) -> None:
    """Idempotent: every success path sets it, so a crash after the insert is finished by any retry."""
    await d[CASES].update_one({"_id": D["case_id"], "appeal_lock": None}, {"$set": {"appeal_lock": aid}})


async def submit(d, subject: str, decision_id: str, text: str | None, key: str,
                 received_at: datetime) -> tuple[int, dict]:
    """(201 created | 200 the existing appeal, its status view). Raises Refused (404, 422, 409)."""
    D = await d[DECISIONS].find_one({**_restrictive(subject), "_id": decision_id},
                                    {"_id": 1, "at": 1, "case_id": 1, "staff": 1})
    if D is None:
        raise Refused(404, "not_found")
    clean = statement(text)
    aid, kh = appeal_id(D["_id"]), key_hash(key)
    cur = await d[CASES].find_one({"_id": aid}, STATUS_FIELDS)
    if cur is not None and kh in (cur.get("keys") or []):
        await _lock(d, D, aid)
        return 200, status(cur)
    if received_at >= window_ends(D["at"]):
        raise Refused(409, "appeal_window_closed")
    if cur is None:
        excluded, orig = await _excluded(d, D)
        doc = {"_id": aid, "kind": "appeal", "schema_v": 1, "subject": subject, "open": True, "state": "open",
               "severity": "A", "due_at": received_at + policy.APPEAL_CLOCK, "rev": 0, "decision_id": D["_id"],
               "original_case_id": D["case_id"], "statement": clean, "keys": [kh], "excluded_staff": excluded,
               "received_at": received_at, "first_received_at": received_at, "created_at": received_at,
               "policy": policy.VERSION, **({"locality": orig["locality"]} if (orig or {}).get("locality") else {})}
        try:
            await d[CASES].insert_one(doc)
            await _lock(d, D, aid)
            return 201, status(doc)
        except DuplicateKeyError:  # an overlapping request under another key stored it first
            cur = await d[CASES].find_one({"_id": aid}, STATUS_FIELDS)
    await d[CASES].update_one({"_id": aid}, {"$addToSet": {"keys": kh}})
    await _lock(d, D, aid)
    return 200, status(cur)
