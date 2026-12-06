"""The legal instruction channel (Tribe 20 P3a-1, CS-138; REQ-176, REQ-177, REQ-179-REQ-181; JRN-123, JRN-125;
Q-7; D-86, D-92).

- **Intake (REQ-176, REQ-177):** only `python -m modules.safety.ops legal intake`, and only when both the operator
  and the verifier are account IDs with a live `lead` grant carrying the `legal` capability. Anything invalid is
  refused before anything is written (no audit row, as the rest of the CLI). A member, a member report (the
  `legal_order` category is never selectable) and non-legal staff cannot create a legal case.
- **The case:** `safety_cases` `kind: legal`, lane `L` (`severity: L`), the instruction under `legal` (authority,
  reference, `received_at` converted to UTC, verification code, verifier, instruction, `state: received`),
  `due_at` = `received_at` + 3 h. The reference lives only there: never in the audit row, an event, a log line or
  the CLI output. No event is emitted (no consumer needs one).
- **Apply:** a legal lead claims the case and acts through the existing actions route with the one action the
  instruction maps to (`policy.LEGAL_INSTRUCTIONS`); `actions.apply` decides it with purpose `legal` and runs the
  intent-first flow (`actions.py`: a T16 legal hold on the subject, then the effect; `fresh_denied_at` and
  `downstream_done_at` on the decision).
- **No reopening (REQ-180, Q-7):** from intake until release, `actions._restricted` refuses unhide and appeal
  reversal; a legal hide row can't be deleted by unhide; the owner-scope T16 legal hold makes T19-C1's own unhide
  check refuse too.
- **Release:** `ops legal release --case` by a live legal lead: the instruction becomes `released`, the T16 hold
  is released and the hidden row loses its legal basis (the profile stays hidden until a lead runs
  `unhide_profile`). One IDs-only audit row.
- **Time (REQ-181):** stored and compared in UTC; `policy.ist` makes the console's IST strings.
"""
from __future__ import annotations

import unicodedata
from datetime import UTC, datetime, timedelta

from modules.identity.accounts import ulid

from . import policy
from .cases import CASES, clock
from .staff import is_legal, live_grant

FUTURE_SKEW = timedelta(minutes=5)


class Refused(Exception):
    pass


async def _legal_lead(d, account_id: str | None, what: str) -> dict:
    g = await live_grant(d, account_id) if account_id else None
    if not is_legal(g):
        raise Refused(f"{what} must be a lead with the legal capability")
    return g


def _reference(text: str | None) -> str:
    ref = unicodedata.normalize("NFC", text or "").strip()
    if not 1 <= len(ref) <= policy.LEGAL_REFERENCE_MAX or any(
            unicodedata.category(ch)[0] == "C" for ch in ref):
        raise Refused(f"reference must be 1-{policy.LEGAL_REFERENCE_MAX} characters, no control or hidden ones")
    return ref


def _received(text: str | None, now: datetime) -> datetime:
    try:
        t = datetime.fromisoformat(text or "")
    except ValueError:
        raise Refused("received-at must be ISO 8601 with an offset") from None
    if t.tzinfo is None:
        raise Refused("received-at must carry its offset")
    t = t.astimezone(UTC)
    if t > now + FUTURE_SKEW:
        raise Refused("received-at is in the future")
    return t


async def intake(d, *, operator: str, authority: str, reference: str, received_at: str, verification: str,
                 verifier: str, instruction: str, handle: str) -> dict:
    from modules.profile import store as profiles
    now = clock()
    await _legal_lead(d, operator, "operator")
    await _legal_lead(d, verifier, "verifier")
    if authority not in policy.LEGAL_AUTHORITIES:
        raise Refused("authority must be court or government")
    if verification not in policy.LEGAL_VERIFICATION:
        raise Refused("verification must be one of " + ", ".join(policy.LEGAL_VERIFICATION))
    if instruction not in policy.LEGAL_INSTRUCTIONS:
        raise Refused("instruction must be restrict, remove_avatar or preserve")
    ref, rec = _reference(reference), _received(received_at, now)
    subject = await profiles.account_for_handle(profiles.db(), handle)
    if subject is None:
        raise Refused("handle unknown")
    cid = "case_" + ulid(int(now.timestamp() * 1000))
    due = rec + policy.LEGAL_CLOCK
    await d[CASES].insert_one({
        "_id": cid, "kind": "legal", "schema_v": 1, "subject": subject, "open": True, "state": "open",
        "severity": "L", "due_at": due, "first_received_at": rec, "rev": 0, "report_count": 0, "links": {},
        "created_at": now, "updated_at": now, "policy": policy.VERSION,
        "legal": {"authority": authority, "reference": ref, "received_at": rec, "verification": verification,
                  "verifier": verifier, "instruction": instruction, "state": "received", "intake_by": operator,
                  "intake_at": now}})
    return {"case_id": cid, "severity": "L", "instruction": instruction, "received_at": rec, "due_at": due,
            "received_at_ist": policy.ist(rec), "due_at_ist": policy.ist(due)}


async def release(d, *, operator: str, case_id: str | None) -> dict:
    from modules.platform_storage import disposition, uploads

    from .actions import DECISIONS, HIDDEN, legal_hold_id
    await _legal_lead(d, operator, "operator")
    now = clock()
    did = f"dec_legal_release_{case_id}"  # T21 H2 (REQ-188): one release per legal case, so one decision row
    c = await d[CASES].find_one_and_update(  # T21 H2: release also closes the case: out of the queues (`open`),
        {"_id": case_id or "", "kind": "legal", "legal.state": {"$ne": "released"}, "acting": None},  # and the
        {"$set": {"legal.state": "released", "legal.released_at": now, "legal.released_by": operator,  # watcher
                  "legal.release_decision": did, "open": False, "state": "closed", "closed_at": now,  # reads
                  "claim": None, "updated_at": now}, "$inc": {"rev": 1}},  # only open cases
        projection={"subject": 1, "rev": 1}, return_document=True)
    if c is None:
        c = await d[CASES].find_one({"_id": case_id or "", "kind": "legal", "legal.release_decision": did},
                                    {"subject": 1, "rev": 1})
        if c is None or await d[DECISIONS].find_one({"_id": did}, {"_id": 1}):
            raise Refused("no standing legal instruction with that case ID")
        # a crash between the close and its decision row: this run writes the row (and finishes the release)
    await d[DECISIONS].update_one({"_id": did}, {"$setOnInsert": {  # IDs and codes only, never the reference
        "state": "applied", "case_id": case_id, "case_rev": c["rev"], "action": "legal_release",
        "reason_code": "legal_release", "staff": operator, "subject": c["subject"], "basis": "legal",
        "legal_case": case_id, "at": now}}, upsert=True)
    held = await disposition.release(uploads.db(), legal_hold_id(case_id), operator, "legal release")
    unmarked = await d[HIDDEN].update_one({"_id": c["subject"], "legal.case": case_id}, {"$unset": {"legal": ""}})
    return {"case_id": case_id, "released_at": now, "released_at_ist": policy.ist(now), "hold_released": held,
            "legal_basis_removed": bool(unmarked.modified_count)}
