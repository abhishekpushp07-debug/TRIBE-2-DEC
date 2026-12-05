"""Moderation actions (Tribe 19 P3a-2, CS-135; REQ-137, REQ-142-REQ-147; D-72, D-76).

`POST /api/v1/safety/cases/{case_id}/actions`, for the live claimant only, applies exactly one action:
- `dismiss`: no violation; the case closes.
- `remove_avatar`: the current avatar is revoked through `profile.avatar.remove_avatar` (the T16 revoke). Reads stop
  at once; a T16 hold keeps the ciphertext.
- `clear_fields`: headline or pronouns cleared, or `display_name` reset to "Tribe member", in one
  `profile.store.commit` (a `profile_rev` bump).
- `hide_profile` / `unhide_profile` (lead only): the `moderation_hidden` lifecycle fact (`safety_hidden`, read by
  the policy providers). Every non-owner viewer then gets the canonical unavailable 404.
- `escalate`: moves the case to lane L or S0 (stricter clock if earlier) and keeps it open.

**Order, so an action applies at most once and never to a changed subject (Q-7):**
1. Checks: the caller holds the live claim on an open case (else 404, checked first), `expected_rev` is the case rev (else `409 case_changed`),
   and `expected_profile_rev` is the subject's (else `409 subject_changed`). An `unhide_profile` while the subject
   is erased, closing or under a T16 hold is `409 restricted_by_policy`; restrictive actions always apply.
2. An acting lock: one compare-and-set on the case (rev, claim, no live lock), so a second request finds it taken.
3. The subject write, with the profile's own compare-and-set on `expected_profile_rev`. On a conflict the lock is
   dropped, nothing is applied and the claim is kept.
4. One compare-and-set on the case that bumps `rev`, records the decision, drops the lock and appends the IDs-only
   `moderation.action_applied` v1 event in the same write.
5. One decision-log row `<case_id>#<rev>` in `safety_decisions` (action, reason code, note, staff, revs).
6. On close, every linked report becomes `reviewed` (REQ-147).

The staff note lives only in the decision log, never in an event, a response or a log line.
"""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from modules.platform_events.producer import with_event
from modules.policy import providers

from . import policy
from .cases import CASES
from .store import REPORTS, Refused as NoteRefused, clean_note

DECISIONS, HIDDEN = "safety_decisions", "safety_hidden"
LOCK_TTL = timedelta(seconds=30)


class Refused(Exception):
    def __init__(self, status: int, code: str):
        super().__init__(code)
        self.status, self.code = status, code


def clock() -> datetime:
    return datetime.now(timezone.utc)


def _db():
    from modules.identity.routes import db  # noqa: PLC0415 - the one app database
    return db()


class Moderation:
    """The policy providers' `moderation` slot: one `_id` lookup in `safety_hidden`."""
    async def hidden(self, account_id):
        return await _db()[HIDDEN].find_one({"_id": account_id}, {"_id": 1}) is not None

    async def hidden_among(self, account_ids):
        ids = list(account_ids)
        return frozenset([h["_id"] async for h in _db()[HIDDEN].find({"_id": {"$in": ids}}, {"_id": 1})]) if ids \
            else frozenset()


def install() -> None:
    providers.REAL.moderation = Moderation()


def _validate(staff: dict, body: dict) -> tuple[str, str, str]:
    action, code = body.get("action"), body.get("reason_code")
    if action not in policy.ACTIONS:
        raise Refused(422, "action_unknown")
    if code not in policy.REASON_CODES:
        raise Refused(422, "reason_unknown")
    if action in policy.LEAD_ONLY and staff["role"] != "lead":
        raise Refused(403, "action_not_allowed")
    if action == "clear_fields" and not (body.get("fields") and set(body["fields"]) <= set(policy.CLEARABLE)):
        raise Refused(422, "fields_unknown")
    if action == "escalate" and body.get("lane") not in policy.ESCALATE_TO:
        raise Refused(422, "lane_unknown")
    try:
        note = clean_note(body.get("note"))
    except NoteRefused as e:
        raise Refused(422, e.code.replace("report_", "action_")) from None
    return action, code, note


async def _restricted(subject: str) -> bool:
    from modules.identity.public import erased  # noqa: PLC0415
    from modules.platform_storage import disposition, uploads  # noqa: PLC0415
    from modules.profile import store as profiles  # noqa: PLC0415
    if await erased(_db(), [subject]) or await providers.closing(subject):
        return True
    doc = await profiles.get(profiles.db(), subject) or {}
    aid = (profiles._fields(doc).get("avatar") or {}).get("value") if doc else None
    probe = {"_id": (aid or {}).get("asset_id") if isinstance(aid, dict) else aid, "owner": subject, "purpose": "avatar"}
    return bool(await disposition.holds_for(uploads.db(), probe))


async def _subject_write(action: str, subject: str, expected_profile_rev: int, body: dict) -> int | None:
    """The subject effect. Returns the new profile rev, or None on a profile conflict (409 subject_changed)."""
    from modules.profile import avatar, store as profiles  # noqa: PLC0415
    pd = profiles.db()
    if action == "remove_avatar":
        try:
            view = await avatar.remove_avatar(subject, expected_profile_rev)
        except profiles.Problem:
            return None
        return view.get("profile_rev", expected_profile_rev)
    if action == "clear_fields":
        doc = await profiles.get(pd, subject)
        if (doc or {}).get("profile_rev", 0) != expected_profile_rev or doc is None:
            return None
        fields = {k: dict(v) for k, v in profiles._fields(doc).items()}
        for f in body["fields"]:
            fields[f]["value"] = policy.CLEARABLE[f]
        return expected_profile_rev + 1 if await profiles.commit(pd, subject, expected_profile_rev, doc, fields) \
            else None
    if action in ("hide_profile", "unhide_profile"):
        d = _db()
        if action == "hide_profile":
            await d[HIDDEN].update_one({"_id": subject}, {"$setOnInsert": {"at": clock()}}, upsert=True)
        else:
            await d[HIDDEN].delete_one({"_id": subject})
        await profiles.bump_policy_epoch(pd, subject)  # every cached card and ETag of this profile is stale
    return expected_profile_rev


async def apply(d, staff: dict, case_id: str, body: dict) -> dict:
    from modules.profile import store as profiles  # noqa: PLC0415
    action, code, note = _validate(staff, body)
    now = clock()
    case = await d[CASES].find_one({"_id": case_id}, {"links": 0, "reporters": 0})
    if case is None:
        raise Refused(404, "not_found")
    claim = case.get("claim") or {}
    if not case.get("open") or claim.get("by") != staff["_id"] or claim.get("until") is None or \
            providers_utc(claim["until"]) <= now:
        raise Refused(404, "not_found")  # before the rev check: no oracle for someone else's case
    if case["rev"] != body.get("expected_rev"):
        raise Refused(409, "case_changed")
    subject = case["subject"]
    prof = await profiles.get(profiles.db(), subject)
    before = (prof or {}).get("profile_rev", 0)
    if before != body.get("expected_profile_rev"):
        raise Refused(409, "subject_changed")
    if action == "unhide_profile" and await _restricted(subject):
        raise Refused(409, "restricted_by_policy")
    token = secrets.token_hex(8)
    locked = await d[CASES].update_one(
        {"_id": case_id, "rev": case["rev"], "open": True, "claim.by": staff["_id"], "claim.until": {"$gt": now},
         "$or": [{"acting": None}, {"acting.until": {"$lte": now}}]},
        {"$set": {"acting": {"token": token, "until": now + LOCK_TTL}}})
    if not locked.modified_count:
        raise Refused(409, "case_changed")
    try:
        after = await _subject_write(action, subject, before, body)
    except BaseException:
        await d[CASES].update_one({"_id": case_id, "acting.token": token}, {"$set": {"acting": None}})
        raise
    if after is None:
        await d[CASES].update_one({"_id": case_id, "acting.token": token}, {"$set": {"acting": None}})
        raise Refused(409, "subject_changed")
    closes = action in policy.CLOSING
    sets = {"acting": None, "updated_at": now,
            "decision": {"action": action, "reason_code": code, "by": staff["_id"], "at": now}}
    if closes:
        sets.update(open=False, state="closed", closed_at=now, claim=None)
    if action == "escalate":
        lane = body["lane"]
        sets.update(severity=lane, due_at=min(providers_utc(case["due_at"]), now + policy.TABLE[
            "legal_order" if lane == "L" else "child_safety"][1]))
    pipeline = await with_event(d, {"$set": sets, "$inc": {"rev": 1}}, "moderation.action_applied", case_id, "rev")
    done = await d[CASES].update_one({"_id": case_id, "acting.token": token}, pipeline)
    if not done.modified_count:  # only if the 30 s lock ran out between steps 3 and 4 (not seen in the races)
        raise Refused(409, "case_changed")
    rev = case["rev"] + 1
    await d[DECISIONS].insert_one({"_id": f"{case_id}#{rev}", "case_id": case_id, "rev": rev, "action": action,
                                   "reason_code": code, "note": note, "staff": staff["_id"], "subject": subject,
                                   "profile_rev_before": before, "profile_rev_after": after, "at": now,
                                   **({"lane": body["lane"]} if action == "escalate" else {}),
                                   **({"fields": sorted(body["fields"])} if action == "clear_fields" else {})})
    if closes:
        await d[REPORTS].update_many({"case_id": case_id}, {"$set": {"state": "reviewed", "reviewed_at": now,
                                                                      "open": False}})
    return {"case_id": case_id, "rev": rev, "state": "closed" if closes else "open", "action": action,
            "decision_id": f"{case_id}#{rev}", "profile_rev": after}


def providers_utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)
