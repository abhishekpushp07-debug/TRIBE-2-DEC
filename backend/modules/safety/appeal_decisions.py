"""Appeal review and decisions, the staff side (Tribe 20 P2a2-2, CS-137; REQ-170-REQ-173; JRN-120, JRN-121;
Q-5, Q-7; D-90).

- **Independent review (REQ-170):** `access.decide` refuses every purpose to a staff ID in the appeal case's
  `excluded_staff`, and claim next never hands it to one, so the original decider and everyone who decided, read or
  claimed the original case can't claim, read, read evidence on or decide it. Every refusal is the canonical 404.
- **Read (REQ-175 data):** `GET /api/v1/safety/appeals/{case_id}` for the live claimant with purpose
  `appeal_review`: the original decision (action, reason code, date, cleared fields), its evidence snapshot, the
  appellant's statement, whether the profile changed since, and the vocab (`policy.appeal_vocab`). Every read writes
  an access row first.
- **Decision (REQ-171), the P3a-R1 pattern (D-77): intent, lock, effect, commit, settle.**
  1. Checks: the admitted claimant (else 404, first), `expected_rev` (else `409 case_changed`). A `reverse` while
     the subject is under a legal hold (owner, avatar or evidence asset), a legal instruction (the original case was
     lane L or its reason `legal`), or erased or closing (the T19 unhide precedence) is `409 restricted_by_policy`:
     nothing is decided, the appeal stays open, becomes `lead_only` and, for a moderator, is released to a lead.
  2. **Intent:** a `kind: appeal` row in `safety_decisions` (the decision log), `prepared`, with a deterministic ID
     and a fixed `plan` (`none`, `unhide`, `restore`, `record`) chosen from the original decision now:
     `hide_profile` -> unhide; `clear_fields` -> restore the cleared values only if `profile_rev` is still the one the
     decision left, else record; `remove_avatar` -> record (a revoked revision is never revived, T16).
  3. **Lock:** one compare-and-set on the appeal case sets `acting.decision`.
  4. **Effect, idempotent:** unhide deletes only the hidden row the original decision made (a later hide stands);
     restore is one `profile.store.commit` with `writer=` the decision ID, so a resume sees its own write; if the
     profile moved meanwhile it records only.
  5. **Commit:** one compare-and-set closes the appeal case with `appeal_outcome` (`upheld`/`reversed`),
     `decided_at`, `appeal_decision_id` and `appeal_effect`.
  6. **Settle:** unlock the original case (`appeal_lock` cleared), then the decision becomes `applied`.
  `actions.reconcile_once` finishes aged appeal intents through `complete`. No event: no consumer needs one (D-90).
"""
from __future__ import annotations

import hashlib

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from . import access, actions, policy
from .cases import CASES
from .store import Refused as NoteRefused
from .store import clean_note

DECISIONS, HIDDEN = actions.DECISIONS, actions.HIDDEN
CRASH_POINTS = ("prepared", "locked", "effect", "committed", "unlocked")
Refused = actions.Refused
OUTCOME = {"uphold": "upheld", "reverse": "reversed"}
PLAN = {"hide_profile": "unhide", "clear_fields": "restore", "remove_avatar": "record",
        "restrict_account": "lift"}  # T21 P1 (REQ-193): reversing the appeal lifts the restriction


def clock():
    return actions.clock()


def decision_id(case_id: str, rev: int, staff_id: str, key: str) -> str:
    return "dec_" + hashlib.sha256(f"appeal\x1f{case_id}\x1f{rev}\x1f{staff_id}\x1f{key}".encode()).hexdigest()[:32]


def _key_hash(key: str) -> str:
    return hashlib.sha256(f"safety.appeal_decision\x1f{key}".encode()).hexdigest()[:32]


def _validate(body: dict) -> tuple[str, str, str]:
    decision, code = body.get("decision"), body.get("reason_code")
    if decision not in policy.APPEAL_DECISIONS:
        raise Refused(422, "decision_unknown")
    if code not in policy.REASON_CODES:
        raise Refused(422, "reason_unknown")
    try:
        note = clean_note(body.get("note"))
    except NoteRefused as e:
        raise Refused(422, e.code.replace("report_", "action_")) from None
    return decision, code, note


async def _appeal(d, case_id: str) -> dict | None:
    c = await d[CASES].find_one({"_id": case_id, "kind": "appeal"}, {"keys": 0})
    return c


async def read_appeal(d, grant: dict, case_id: str) -> dict | None:
    from modules.profile import store as profiles

    from .staff import _row
    now = clock()
    c = await _appeal(d, case_id)
    if not access.decide(grant, c, "appeal_review", now):
        return None
    o = await d[DECISIONS].find_one({"_id": c["decision_id"]}, {"action": 1, "reason_code": 1, "at": 1,
                                                                "evidence": 1, "fields": 1, "profile_rev_after": 1})
    rev_now = ((await profiles.get(profiles.db(), c["subject"])) or {}).get("profile_rev", 0)
    await _row(d, grant, case_id, now, read="appeal", purpose="appeal_review")  # the row first
    ev = o.get("evidence") or {}
    return {"case_id": c["_id"], "kind": "appeal", "state": c.get("state", "open"), "rev": c["rev"],
            "due_at": c["due_at"], "received_at": c["received_at"], "lead_only": bool(c.get("lead_only")),
            "claim": {"fence": c["claim"]["fence"], "until": c["claim"]["until"]},
            "statement": c.get("statement", ""),
            "original": {"decision_id": o["_id"], "action": o["action"], "reason_code": o["reason_code"],
                         "decided_at": o["at"], "fields": o.get("fields") or []},
            "evidence": {"fields": ev.get("fields") or {}, "avatar": ev.get("avatar"),
                         "reason_code": ev.get("reason_code"), "at": ev.get("at")},
            "subject": {"profile_rev": rev_now, "changed_since_decision": rev_now != o.get("profile_rev_after")},
            "vocab": policy.appeal_vocab()}


async def _legal_or_precedence(o: dict, orig_case: dict | None) -> bool:
    """REQ-172: a legal instruction or hold, or the T19 unhide precedence (erased, closing, held)."""
    from modules.platform_storage import disposition, uploads
    if o.get("reason_code") == "legal" or (orig_case or {}).get("severity") == "L":
        return True
    if await actions._restricted(o["subject"]):
        return True
    av = (o.get("evidence") or {}).get("avatar")
    return bool(av) and await disposition.held(uploads.db(), {"_id": av["asset_id"], "owner": o["subject"],
                                                              "purpose": "avatar"})


async def _escalate(d, case: dict, staff: dict, now) -> None:
    sets = {"lead_only": True, "escalated": {"at": now, "reason": "restricted_by_policy"}, "updated_at": now}
    if staff["role"] != "lead":
        sets["claim"] = None  # released, so a lead can claim it
    await d[CASES].update_one({"_id": case["_id"], "rev": case["rev"], "open": True, "acting": None},
                              {"$set": sets, "$inc": {"rev": 1}})


def _restore_values(o: dict) -> dict | None:
    """The values `clear_fields` cleared: kept on the decision since P2a2-2, else from the evidence snapshot."""
    fields, kept, snap = o.get("fields") or [], o.get("cleared"), (o.get("evidence") or {}).get("fields") or {}
    src = kept if isinstance(kept, dict) and set(fields) <= set(kept) else snap if set(fields) <= set(snap) else None
    return None if src is None or not fields else {f: src[f] for f in fields}


async def decide(d, staff: dict, case_id: str, body: dict, key: str, hooks: dict | None = None) -> dict:
    from modules.profile import store as profiles
    decision, code, note = _validate(body)
    now = clock()
    case = await _appeal(d, case_id)
    if case is None:
        raise Refused(404, "not_found")
    did, kh = decision_id(case_id, case["rev"], staff["_id"], key), _key_hash(key)
    for cand in dict.fromkeys([did, (case.get("acting") or {}).get("decision"), case.get("appeal_decision_id")]):
        prior = await d[DECISIONS].find_one({"_id": cand, "staff": staff["_id"], "key_hash": kh}) if cand else None
        if prior is not None:  # this same request again after a crash: resume, never twice
            return await _resume(d, prior, hooks)
    if not access.decide(staff, case, "appeal_review", now):
        raise Refused(404, "not_found")
    if case["rev"] != body.get("expected_rev"):
        raise Refused(409, "case_changed")
    o = await d[DECISIONS].find_one({"_id": case["decision_id"]})
    before = ((await profiles.get(profiles.db(), case["subject"])) or {}).get("profile_rev", 0)
    plan, restore = "none", None
    if decision == "reverse":
        if await _legal_or_precedence(o, await d[CASES].find_one({"_id": case["original_case_id"]}, {"severity": 1})):
            await _escalate(d, case, staff, now)
            raise Refused(409, "restricted_by_policy")
        plan = PLAN[o["action"]]
        if plan == "restore":
            restore = _restore_values(o)
            plan = "restore" if restore is not None and before == o.get("profile_rev_after") else "record"
    intent = {"_id": did, "kind": "appeal", "state": "prepared", "case_id": case_id, "case_rev": case["rev"],
              "action": decision, "reason_code": code, "note": note, "staff": staff["_id"],
              "subject": case["subject"], "key_hash": kh, "at": now, "original_decision": o["_id"],
              "original_case_id": case["original_case_id"], "original_action": o["action"], "plan": plan,
              "profile_rev_before": before, **({"restore": restore} if plan == "restore" else {})}
    try:
        await d[DECISIONS].insert_one(intent)
    except DuplicateKeyError:
        return await _resume(d, await d[DECISIONS].find_one({"_id": did}), hooks)
    await actions._hook(hooks, "prepared")
    locked = await d[CASES].update_one(
        {"_id": case_id, "rev": case["rev"], "open": True, "claim.by": staff["_id"], "claim.until": {"$gt": now},
         "acting": None}, {"$set": {"acting": {"decision": did, "at": now}}})
    if not locked.modified_count:
        await _abort(d, intent, "case_changed")
        raise Refused(409, "case_changed")
    await actions._hook(hooks, "locked")
    return await _finish(d, intent, hooks)


async def _effect(d, D: dict) -> str:
    """Safe to run again. Returns `unhidden`, `restored`, `recorded` or `none`."""
    from modules.profile import store as profiles
    pd, subject, did, plan = profiles.db(), D["subject"], D["_id"], D["plan"]
    if plan == "unhide":
        row = await d[HIDDEN].find_one({"_id": subject}, {"decision": 1})
        if row is not None and (row.get("legal") or row.get("decision") not in (None, D["original_decision"])):
            return "recorded"  # a later hide stands (precedence): this reversal does not lift it
        if row is not None:
            await d[HIDDEN].delete_one({"_id": subject, "decision": row.get("decision")})
        await profiles.bump_policy_epoch(pd, subject)  # every cached card and ETag is stale; harmless again
        return "unhidden"
    if plan == "lift":
        from modules import trust  # noqa: PLC0415
        await trust.lift(D["original_decision"], D["staff"], "appeal_reversed")  # a no-op once lifted or ended
        return "lifted"
    if plan == "restore":
        doc = await profiles.get(pd, subject)
        if profiles.written_by(doc, did):
            return "restored"
        if doc is None or doc.get("profile_rev", 0) != D["profile_rev_before"]:
            return "recorded"  # the subject edited since: record the reversal only
        fields = {k: dict(v) for k, v in profiles._fields(doc).items()}
        for f, v in D["restore"].items():
            fields[f]["value"] = v
        if await profiles.commit(pd, subject, D["profile_rev_before"], doc, fields, writer=did) or \
                profiles.written_by(await profiles.get(pd, subject), did):
            return "restored"
        return "recorded"
    return "recorded" if plan == "record" else "none"


async def _commit(d, D: dict, effect: str) -> dict | None:
    cid, did, now = D["case_id"], D["_id"], clock()
    case = await d[CASES].find_one({"_id": cid}, {"acting": 1, "appeal_decision_id": 1, "rev": 1, "appeal_effect": 1})
    if case is None:
        return None
    if case.get("appeal_decision_id") == did:
        return case
    if (case.get("acting") or {}).get("decision") != did:
        return None
    done = await d[CASES].find_one_and_update(
        {"_id": cid, "acting.decision": did},
        {"$set": {"acting": None, "open": False, "state": "closed", "closed_at": now, "claim": None,
                  "appeal_decision_id": did, "appeal_outcome": OUTCOME[D["action"]], "appeal_effect": effect,
                  "decided_at": now, "updated_at": now}, "$inc": {"rev": 1}},
        projection={"rev": 1, "appeal_effect": 1, "appeal_decision_id": 1}, return_document=ReturnDocument.AFTER)
    if done is None:
        again = await d[CASES].find_one({"_id": cid}, {"appeal_decision_id": 1, "rev": 1, "appeal_effect": 1})
        return again if (again or {}).get("appeal_decision_id") == did else None
    return done


def _view(D: dict, rev: int, effect: str) -> dict:
    return {"case_id": D["case_id"], "rev": rev, "state": "closed", "decision": D["action"],
            "outcome": OUTCOME[D["action"]], "effect": effect, "decision_id": D["_id"]}


async def _finish(d, D: dict, hooks) -> dict:
    effect = await _effect(d, D)
    await actions._hook(hooks, "effect")
    case = await _commit(d, D, effect)
    if case is None:
        raise Refused(409, "case_changed")
    await actions._hook(hooks, "committed")
    return await _settle(d, D, case, hooks)


async def _settle(d, D: dict, case: dict, hooks) -> dict:
    await d[CASES].update_one({"_id": D["original_case_id"], "appeal_lock": D["case_id"]},
                              {"$set": {"appeal_lock": None}})  # the original decision is unlocked
    await actions._hook(hooks, "unlocked")
    effect = case.get("appeal_effect")
    await d[DECISIONS].update_one({"_id": D["_id"], "state": "prepared"},
                                  {"$set": {"state": "applied", "rev": case["rev"], "effect": effect,
                                            "applied_at": clock()}})
    return _view(D, case["rev"], effect)


async def _abort(d, D: dict, reason: str) -> None:
    """Before the lock nothing was changed: release a lock it may hold, then mark it aborted (from prepared only)."""
    await d[CASES].update_one({"_id": D["case_id"], "acting.decision": D["_id"]}, {"$set": {"acting": None}})
    await d[DECISIONS].update_one({"_id": D["_id"], "state": "prepared"},
                                  {"$set": {"state": "aborted", "abort_reason": reason, "aborted_at": clock()}})


async def complete(d, D: dict, hooks) -> dict:
    """One `prepared` appeal intent to its end (the reconciler and a same-key retry)."""
    case = await d[CASES].find_one({"_id": D["case_id"]}, {"acting": 1, "appeal_decision_id": 1, "rev": 1,
                                                          "appeal_effect": 1})
    if case is not None and case.get("appeal_decision_id") == D["_id"]:
        return await _settle(d, D, case, hooks)
    if case is None or (case.get("acting") or {}).get("decision") != D["_id"]:
        await _abort(d, D, "not_locked")
        raise Refused(409, "case_changed")
    return await _finish(d, D, hooks)


async def _resume(d, D: dict, hooks) -> dict:
    if D["state"] == "applied":
        return _view(D, D["rev"], D.get("effect"))
    if D["state"] == "aborted":
        raise Refused(409, "case_changed")
    return await complete(d, D, hooks)
