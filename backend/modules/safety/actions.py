"""Moderation actions (Tribe 19 P3a-2, CS-135; REQ-137, REQ-142-REQ-147; D-72, D-76).

`POST /api/v1/safety/cases/{case_id}/actions`, for the live claimant only, applies exactly one action:
- `dismiss`: no violation; the case closes.
- `remove_avatar`: the current avatar is revoked through `profile.avatar.remove_avatar` (the T16 revoke). Reads stop
  at once; a T16 hold keeps the ciphertext.
- `clear_fields`: headline or pronouns cleared, or `display_name` reset to "Tribe member", in one
  `profile.store.commit` (a `profile_rev` bump).
- `hide_profile` (moderator or lead; T20 H1) / `unhide_profile` (lead only): the `moderation_hidden` lifecycle fact (`safety_hidden`, read by
  the policy providers). Every non-owner viewer then gets the canonical unavailable 404.
- `escalate`: moves the case to lane L or S0 (stricter clock if earlier) and keeps it open.

**Crash-safe order (T19 P3a-R1, D-77): intent, effect, commit.** An action applies at most once and never to a
changed subject (Q-7). A kill at any point leaves no closed case without an `applied` decision, and no `applied`
decision without its effect.
1. Checks: the live claim on an open case (else 404, checked first), `expected_rev` (else `409 case_changed`) and
   `expected_profile_rev` (else `409 subject_changed`). `unhide_profile` while the subject is erased, closing or held
   is `409 restricted_by_policy`.
2. **Intent:** the decision row is inserted first, as `prepared`. Its ID is deterministic, from the case ID, the case
   rev, the staff ID and the hashed Idempotency-Key. It holds what a resume needs: the expected revs, the avatar asset
   and `was_hidden`.
3. **Lock:** one compare-and-set on the case (rev, open, live claim, no lock) sets `acting.decision`. A loser marks
   its intent `aborted` (`case_changed`). The lock has no timer: it holds until the commit or an abort.
4. **Effect, idempotent:** profile writes carry the decision ID (`profile.store.commit(writer=)`), so a resume can
   see its own write. The avatar revoke and the hide/unhide row are no-ops when already done.
5. **Commit:** one compare-and-set on the case (only if `acting.decision` is this decision). It bumps `rev`, closes or
   escalates, records `decision_id` and appends the IDs-only `moderation.action_applied` v1 event, all in the same
   pipeline (T13).
6. On close, the linked reports become `reviewed` (REQ-147). Then the decision becomes `applied`, only from
   `prepared`, so an `aborted` intent never turns `applied`.

`reconcile_once` is the `safety_actions` worker kind: its own lease, the triage gating, `ops pause safety_actions`. It
finishes every `prepared` intent older than the claim TTL:
- committed: step 6;
- still locked and valid: steps 4-6;
- otherwise: `aborted` with an IDs-only reason, undoing any hide/unhide it made.

Idle, it only reads.

The staff note lives only in the decision log, never in an event, a response or a log line.
"""
from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from modules.platform_events.producer import with_event
from modules.policy import providers

from . import access, policy
from .cases import CASES
from .staff import CLAIM_TTL
from .store import REPORTS, Refused as NoteRefused, clean_note

DECISIONS, HIDDEN = "safety_decisions", "safety_hidden"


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
    if action not in policy.ACTIONS and action != "preserve":  # `preserve` is a legal instruction only (apply)
        raise Refused(422, "action_unknown")
    if code not in policy.REASON_CODES:
        raise Refused(422, "reason_unknown")
    if code not in policy.reasons_for(action):  # T21 P4c (D-109): before any read or write, nothing changes
        raise Refused(422, "reason_not_for_action")
    if action in policy.LEAD_ONLY and staff["role"] != "lead":
        raise Refused(403, "action_not_allowed")
    if action == "clear_fields" and not (body.get("fields") and set(body["fields"]) <= set(policy.CLEARABLE)):
        raise Refused(422, "fields_unknown")
    if action == "escalate" and body.get("lane") not in policy.ESCALATE_TO:
        raise Refused(422, "lane_unknown")
    if action == "restrict_account":  # T21 P1 (REQ-190): capabilities from the registry, a fixed duration
        from modules import trust  # noqa: PLC0415
        try:
            trust.validate(body)
        except ValueError as e:
            raise Refused(422, str(e)) from None
    try:
        note = clean_note(body.get("note"))
    except NoteRefused as e:
        raise Refused(422, e.code.replace("report_", "action_")) from None
    return action, code, note


async def legal_standing(d, subject: str) -> bool:
    """A legal instruction about the subject that has not been released (from intake on)."""
    return await d[CASES].find_one({"subject": subject, "kind": "legal", "legal.state": {"$ne": "released"}},
                                   {"_id": 1}) is not None


def legal_hold_id(case_id: str) -> str:
    return "hold_legal_" + case_id


async def _legal_hold(D: dict) -> None:
    """T20 P3a-1 (REQ-179): every applied instruction places one T16 `legal` (read-blocking) hold on the subject's
    assets (owner scope), idempotent by its derived ID. It refuses fresh reads at once, and any code that honours
    T16 holds (T19-C1 included) refuses unhide while it stands. `legal release` lifts it."""
    from modules.platform_storage import disposition, uploads  # noqa: PLC0415
    await disposition.hold(uploads.db(), "owner", D["subject"], f"safety:{D['_id']}", "legal_instruction",
                           hold_id=legal_hold_id(D["legal_case"]))


async def _mark(d, did: str, field: str) -> None:
    await d[DECISIONS].update_one({"_id": did, field: None}, {"$set": {field: clock()}})


async def _restricted(subject: str) -> bool:
    from modules.identity.public import erased  # noqa: PLC0415
    from modules.platform_storage import disposition, uploads  # noqa: PLC0415
    from modules.profile import store as profiles  # noqa: PLC0415
    if await erased(_db(), [subject]) or await providers.closing(subject):
        return True
    if await legal_standing(_db(), subject):  # T20 P3a-1 (REQ-180): only `legal release` lifts it
        return True
    doc = await profiles.get(profiles.db(), subject) or {}
    aid = (profiles._fields(doc).get("avatar") or {}).get("value") if doc else None
    probe = {"_id": (aid or {}).get("asset_id") if isinstance(aid, dict) else aid, "owner": subject, "purpose": "avatar"}
    return await disposition.held(uploads.db(), probe)  # legal holds; a `retain` hold (T20 P1-R1) restricts nothing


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


CRASH_POINTS = ("prepared", "locked", "effect_profile", "effect", "committed", "reviewed")
LEGAL_CRASH_POINTS = ("prepared", "locked", "legal_hold", "effect", "committed", "reviewed")  # T20 P3a-1
KIND = "safety_actions"  # the reconciler's lease and pause kind (platform_events.leases.KINDS)
RECONCILE_LIMIT = 200


async def _hook(hooks, point: str) -> None:
    fn = (hooks or {}).get(point)
    if fn is not None:
        r = fn()
        if hasattr(r, "__await__"):
            await r


def decision_id(case_id: str, rev: int, staff_id: str, key: str) -> str:
    """Deterministic per (case, case rev, staff, Idempotency-Key); the key is only ever hashed."""
    return "dec_" + hashlib.sha256(f"{case_id}\x1f{rev}\x1f{staff_id}\x1f{key}".encode()).hexdigest()[:32]


def _key_hash(key: str) -> str:
    return hashlib.sha256(f"safety.action\x1f{key}".encode()).hexdigest()[:32]


def _avatar_asset(doc: dict | None) -> str | None:
    from modules.profile import store as profiles  # noqa: PLC0415
    v = (profiles._fields(doc).get("avatar") or {}).get("value") if doc else None
    return v.get("asset_id") if isinstance(v, dict) else v


async def apply(d, staff: dict, case_id: str, body: dict, key: str | None = None, hooks: dict | None = None) -> dict:
    from modules.profile import store as profiles  # noqa: PLC0415
    action, code, note = _validate(staff, body)
    now = clock()
    case = await d[CASES].find_one({"_id": case_id}, {"links": 0, "reporters": 0})
    if case is None:
        raise Refused(404, "not_found")
    key = key or secrets.token_hex(16)
    did, kh = decision_id(case_id, case["rev"], staff["_id"], key), _key_hash(key)
    for cand in dict.fromkeys([did, (case.get("acting") or {}).get("decision"), case.get("decision_id")]):
        prior = await d[DECISIONS].find_one({"_id": cand, "staff": staff["_id"], "key_hash": kh}) if cand else None
        if prior is not None:  # this same request again after a crash (even past its commit): resume, never twice
            return await _resume(d, prior, hooks)
    legal = case.get("kind") == "legal"  # T20 P3a-1: a legal case is acted on with purpose `legal` only
    if not access.decide(staff, case, "legal" if legal else "review", now):  # T20 P1: decided live
        raise Refused(404, "not_found")  # before the rev check: no oracle for someone else's case
    if legal and action != policy.LEGAL_INSTRUCTIONS.get((case.get("legal") or {}).get("instruction")):
        raise Refused(422, "action_not_instructed")
    if not legal and action == "preserve":
        raise Refused(422, "action_unknown")
    if case["rev"] != body.get("expected_rev"):
        raise Refused(409, "case_changed")
    subject = case["subject"]
    prof = await profiles.get(profiles.db(), subject)
    before = (prof or {}).get("profile_rev", 0)
    if before != body.get("expected_profile_rev"):
        raise Refused(409, "subject_changed")
    if action == "unhide_profile" and await _restricted(subject):
        raise Refused(409, "restricted_by_policy")
    intent = {"_id": did, "state": "prepared", "case_id": case_id, "case_rev": case["rev"], "action": action,
              "reason_code": code, "note": note, "staff": staff["_id"], "subject": subject, "key_hash": kh,
              "profile_rev_before": before, "at": now,
              **({"basis": "legal", "legal_case": case_id} if legal else {}),
              **({"lane": body["lane"]} if action == "escalate" else {}),
              **(_restriction(body, now) if action == "restrict_account" else {}),
              **({"fields": sorted(body["fields"]),  # T20 P2a2-2: the stored values it clears, for a reversal
                  "cleared": {f: profiles._fields(prof)[f]["value"] for f in body["fields"]} if prof else {}}
                 if action == "clear_fields" else {}),
              **({"asset_id": _avatar_asset(prof)} if action == "remove_avatar" else {}),
              **({"was_hidden": await d[HIDDEN].find_one({"_id": subject}, {"_id": 1}) is not None}
                 if action == "unhide_profile" else {}),
              **(await _snapshot(prof, subject, code, before, now) if action in policy.RESTRICTIVE else {})}
    try:
        await d[DECISIONS].insert_one(intent)
    except DuplicateKeyError:
        return await _resume(d, await d[DECISIONS].find_one({"_id": did}), hooks)
    await _hook(hooks, "prepared")
    if action == "restrict_account":  # T21 P1 (JRN-131): one standing restriction per account
        from modules import trust  # noqa: PLC0415
        if not await trust.claim_head(subject, did, intent["until"], now):
            await _abort(d, intent, "case_changed")
            raise Refused(409, "case_changed")
    locked = await d[CASES].update_one(
        {"_id": case_id, "rev": case["rev"], "open": True, "claim.by": staff["_id"], "claim.until": {"$gt": now},
         "acting": None, "appeal_lock": None},  # T20 P2a2-1 (REQ-167): an appealed case takes no new action
        {"$set": {"acting": {"decision": did, "at": now}}})
    if not locked.modified_count:
        await _abort(d, intent, "case_changed")
        raise Refused(409, "case_changed")
    await _hook(hooks, "locked")
    return await _finish(d, intent, hooks)


async def lift_restriction(d, staff: dict, restriction_id: str, code: str) -> dict:
    """T21 P1 (REQ-190): a lead lifts an active restriction. The lift is logged first (one `lift_restriction` row,
    IDs and codes only), then applied; a rerun after a crash finds the row and finishes the lift."""
    from modules import trust  # noqa: PLC0415
    if staff["role"] != "lead":
        raise Refused(403, "action_not_allowed")
    if code not in policy.REASON_CODES:
        raise Refused(422, "reason_unknown")
    v = await trust.view(restriction_id)
    D = await d[DECISIONS].find_one({"_id": restriction_id, "action": "restrict_account", "state": "applied"},
                                    {"subject": 1, "case_id": 1})
    if v is None or D is None:
        raise Refused(404, "not_found")
    if v["state"] != "active":
        raise Refused(409, "restriction_not_active")
    lid = f"dec_lift_{restriction_id}"
    await d[DECISIONS].update_one({"_id": lid}, {"$setOnInsert": {
        "state": "applied", "action": "lift_restriction", "reason_code": code, "staff": staff["_id"],
        "subject": D["subject"], "case_id": D["case_id"], "restriction": restriction_id, "at": clock()}}, upsert=True)
    r = await trust.lift(restriction_id, staff["_id"], code)
    return {"restriction_id": restriction_id, "state": "lifted", "log_id": lid,
            "lifted_at": (r or {}).get("lifted_at") or (await trust.view(restriction_id) or {}).get("lifted_at")}


def _restriction(body: dict, now: datetime) -> dict:
    """T21 P1: what the effect writes, fixed in the intent (so a resume writes the same `until`)."""
    from modules import trust  # noqa: PLC0415
    caps, dur = trust.validate(body)
    return {"capabilities": caps, "duration": dur, "until": now + trust.DURATIONS[dur]}


async def _snapshot(prof: dict | None, subject: str, code: str, before: int, now: datetime) -> dict:
    """T20 P1 (REQ-163): what was shared beyond Owner at decision time, the avatar asset and the profile revision
    that pointed at it, and the reason. Written with the intent, so a crash never loses it."""
    from modules.profile import store as profiles  # noqa: PLC0415
    fields = await profiles.staff_view(profiles.db(), subject)
    fields.pop("avatar", None)
    aid = _avatar_asset(prof)
    return {"evidence": {"fields": fields, "avatar": {"asset_id": aid, "profile_rev": before} if aid else None,
                         "reason_code": code, "at": now},
            "hold_until": now + policy.APPEAL_WINDOW + policy.EVIDENCE_GRACE}


def evidence_hold_id(decision_id: str) -> str:
    return "hold_ev_" + decision_id


async def _evidence_hold(d, D: dict) -> None:
    """T20 P1 (REQ-163), P1-R1 (D-87): the `case_evidence` hold, a T16 `retain` hold (it stops disposition and
    crypto-shred, not reads), through `disposition.retain`. Its ID is derived from the decision and placed by an
    idempotent upsert, so a crash between placing and recording it still leaves exactly one. Run before the effect
    and again when settling, so the hold is in place before the case can close."""
    av = (D.get("evidence") or {}).get("avatar")
    if D["action"] not in policy.HOLDING or not av:
        return
    if ((await d[DECISIONS].find_one({"_id": D["_id"]}, {"hold_id": 1})) or {}).get("hold_id"):
        return
    from modules.platform_storage import disposition, uploads  # noqa: PLC0415 - T16's public hold
    hid = await disposition.retain(uploads.db(), av["asset_id"], f"safety:{D['_id']}", "case_evidence",
                                   D["hold_until"], hold_id=evidence_hold_id(D["_id"]))
    await d[DECISIONS].update_one({"_id": D["_id"], "hold_id": None}, {"$set": {"hold_id": hid}})


async def _effect(d, D: dict, hooks) -> int | None:
    """The subject effect, safe to run again: the profile rev after it, or None when the subject changed and this
    decision's own write is not in (stale)."""
    from modules.platform_storage import reads, uploads  # noqa: PLC0415
    from modules.profile import avatar, store as profiles  # noqa: PLC0415
    pd, subject, exp, did, a = profiles.db(), D["subject"], D["profile_rev_before"], D["_id"], D["action"]
    await _evidence_hold(d, D)
    doc = await profiles.get(pd, subject)
    mine = profiles.written_by(doc, did)
    rev = exp + 1 if mine else (doc or {}).get("profile_rev", 0)
    if not mine and rev != exp:
        return None
    legal = D.get("basis") == "legal"
    if legal:
        await _legal_hold(D)  # fresh asset reads are refused from here on
        await _hook(hooks, "legal_hold")
    if a == "remove_avatar":
        if not mine:
            try:
                rev = (await avatar.remove_avatar(subject, exp, writer=did, revoke=False))["profile_rev"]
            except profiles.Problem:
                return None
            await _hook(hooks, "effect_profile")
        if D.get("asset_id"):
            await reads.revoke(uploads.db(), D["asset_id"], "system")  # a no-op once revoked
    elif a == "clear_fields":
        if not mine:
            if doc is None:
                return None
            fields = {k: dict(v) for k, v in profiles._fields(doc).items()}
            for f in D["fields"]:
                fields[f]["value"] = policy.CLEARABLE[f]
            if not await profiles.commit(pd, subject, exp, doc, fields, writer=did) and \
                    not profiles.written_by(await profiles.get(pd, subject), did):
                return None
            rev = exp + 1
    elif a == "hide_profile":
        upd = {"$setOnInsert": {"at": clock(), "decision": did},
               **({"$set": {"legal": {"case": D["legal_case"], "decision": did}}} if legal else {})}
        try:
            await d[HIDDEN].update_one({"_id": subject}, upd, upsert=True)
        except DuplicateKeyError:  # a concurrent hide inserted it first: the legal basis still goes on
            if legal:
                await d[HIDDEN].update_one({"_id": subject}, {"$set": upd["$set"]})
        if legal:
            await _mark(d, did, "fresh_denied_at")  # card reads see the hidden row from here on
        row = await d[HIDDEN].find_one({"_id": subject}, {"decision": 1})
        if (row or {}).get("decision") == did:  # T21 P3: this decision set it; its one entry, once per decision
            from modules.trust import revocations  # noqa: PLC0415
            await revocations.record(d, f"hidden:{did}", revocations.entry("hidden", [subject]))
        await profiles.bump_policy_epoch(pd, subject)  # every cached card and ETag of this profile is stale
    elif a == "unhide_profile":
        await d[HIDDEN].delete_one({"_id": subject, "legal": None})  # T20 P3a-1: a legal hide is never lifted here
        await profiles.bump_policy_epoch(pd, subject)
    elif a == "restrict_account":  # T21 P1: one row per decision; never a ban, a sign-out or an erasure
        from modules import trust  # noqa: PLC0415
        await trust.write_restriction(D)
    elif a == "preserve":  # T20 P3a-1: the hold above, and the subject's safety records are marked preserved
        for coll in (CASES, DECISIONS, REPORTS):
            await d[coll].update_many({"subject": subject, "preserved_by": None},
                                      {"$set": {"preserved_by": D["legal_case"]}})
    if legal:
        await _mark(d, did, "fresh_denied_at")
        await _mark(d, did, "downstream_done_at")  # cache epoch, revoke and record marking are all in
    return rev


async def _commit(d, D: dict) -> dict | None:
    """The case compare-and-set, once: None when the lock is not this decision's and it never committed."""
    cid, did = D["case_id"], D["_id"]
    case = await d[CASES].find_one({"_id": cid}, {"due_at": 1, "acting": 1, "decision_id": 1, "rev": 1, "open": 1,
                                                  "legal": 1})
    if case is None:
        return None
    if case.get("decision_id") == did:
        return case
    if (case.get("acting") or {}).get("decision") != did:
        return None
    now = clock()
    sets = {"acting": None, "updated_at": now, "decision_id": did,
            "decision": {"id": did, "action": D["action"], "reason_code": D["reason_code"], "by": D["staff"],
                         "at": now}}
    if D["action"] in policy.CLOSING:
        sets.update(open=False, state="closed", closed_at=now, claim=None)
    if D.get("basis") == "legal":  # T20 P3a-1: the instruction now stands as applied, until `legal release`
        sets["legal"] = {**case["legal"], "state": "applied", "applied_at": now, "decision": did}  # under the lock
    if D["action"] == "escalate":
        lane = D["lane"]
        sets.update(severity=lane, due_at=min(providers_utc(case["due_at"]), now + policy.TABLE[
            "legal_order" if lane == "L" else "child_safety"][1]))
    pipeline = await with_event(d, {"$set": sets, "$inc": {"rev": 1}}, "moderation.action_applied", cid, "rev")
    done = await d[CASES].find_one_and_update({"_id": cid, "acting.decision": did}, pipeline,
                                              projection={"rev": 1, "open": 1}, return_document=ReturnDocument.AFTER)
    if done is None:
        again = await d[CASES].find_one({"_id": cid}, {"decision_id": 1, "rev": 1, "open": 1})
        return again if (again or {}).get("decision_id") == did else None
    return done


async def _finish(d, D: dict, hooks) -> dict:
    after = await _effect(d, D, hooks)
    if after is None:
        await _abort(d, D, "subject_changed")
        raise Refused(409, "subject_changed")
    await _hook(hooks, "effect")
    case = await _commit(d, D)
    if case is None:
        raise Refused(409, "case_changed")
    await _hook(hooks, "committed")
    return await _settle(d, D, case, after, hooks)


async def _settle(d, D: dict, case: dict, after: int, hooks) -> dict:
    now = clock()
    await _evidence_hold(d, D)
    closes = D["action"] in policy.CLOSING
    if closes:
        await d[REPORTS].update_many({"case_id": D["case_id"], "state": {"$ne": "reviewed"}},
                                     {"$set": {"state": "reviewed", "reviewed_at": now, "open": False}})
        await _hook(hooks, "reviewed")
    await d[DECISIONS].update_one({"_id": D["_id"], "state": "prepared"},  # never from aborted (no retroactive edit)
                                  {"$set": {"state": "applied", "rev": case["rev"], "profile_rev_after": after,
                                            "applied_at": now}})
    return {"case_id": D["case_id"], "rev": case["rev"], "state": "closed" if closes else "open",
            "action": D["action"], "decision_id": D["_id"], "profile_rev": after}


async def _abort(d, D: dict, reason: str) -> None:
    """Undo a hide/unhide this intent may have made, release its lock, then mark it aborted (from prepared only).
    Profile actions abort only when their own write is not in, so there is nothing of theirs to undo."""
    from modules.profile import store as profiles  # noqa: PLC0415
    subject, did = D["subject"], D["_id"]
    if D.get("action") == "restrict_account":  # T21 P1: an aborted restriction never stands
        from modules import trust  # noqa: PLC0415
        await trust.release_head(subject, did)
    if D.get("basis") == "legal":  # T20 P3a-1: undo this intent's own legal marks (never another's)
        from modules.platform_storage import disposition, uploads  # noqa: PLC0415
        await d[HIDDEN].update_one({"_id": subject, "legal.decision": did}, {"$unset": {"legal": ""}})
        await disposition.release(uploads.db(), legal_hold_id(D["legal_case"]), "system", "legal intent aborted")
    if D["action"] == "hide_profile":
        if (await d[HIDDEN].delete_one({"_id": subject, "decision": did})).deleted_count:
            await profiles.bump_policy_epoch(profiles.db(), subject)
    elif D["action"] == "unhide_profile" and D.get("was_hidden"):
        try:
            r = await d[HIDDEN].update_one({"_id": subject}, {"$setOnInsert": {"at": clock(), "decision": did}},
                                           upsert=True)
            if r.upserted_id is not None:
                await profiles.bump_policy_epoch(profiles.db(), subject)
        except DuplicateKeyError:
            pass
    held = ((await d[DECISIONS].find_one({"_id": did}, {"hold_id": 1})) or {}).get("hold_id")
    if held:  # T20 P1: an aborted decision keeps no evidence hold
        from modules.platform_storage import disposition, uploads  # noqa: PLC0415
        await disposition.release(uploads.db(), held, f"safety:{did}", "decision aborted")
    await d[CASES].update_one({"_id": D["case_id"], "acting.decision": did}, {"$set": {"acting": None}})
    await d[DECISIONS].update_one({"_id": did, "state": "prepared"},
                                  {"$set": {"state": "aborted", "abort_reason": reason, "aborted_at": clock()}})


async def _complete(d, D: dict, hooks) -> dict:
    """One `prepared` intent to its end: settled when committed, finished when still locked and valid, else aborted."""
    from modules.profile import store as profiles  # noqa: PLC0415
    if D.get("kind") == "appeal":  # T20 P2a2-2: an appeal decision, the same reconciler
        from . import appeal_decisions  # noqa: PLC0415
        return await appeal_decisions.complete(d, D, hooks)
    case = await d[CASES].find_one({"_id": D["case_id"]}, {"acting": 1, "decision_id": 1, "rev": 1, "open": 1})
    if case is not None and case.get("decision_id") == D["_id"]:  # the effect came before the commit
        doc = await profiles.get(profiles.db(), D["subject"])
        after = D["profile_rev_before"] + (1 if profiles.written_by(doc, D["_id"]) else 0)
        return await _settle(d, D, case, after, hooks)
    if case is None or (case.get("acting") or {}).get("decision") != D["_id"]:
        await _abort(d, D, "not_locked")
        raise Refused(409, "case_changed")
    if D["action"] == "unhide_profile" and await _restricted(D["subject"]):
        await _abort(d, D, "restricted_by_policy")
        raise Refused(409, "restricted_by_policy")
    return await _finish(d, D, hooks)


async def _resume(d, D: dict, hooks) -> dict:
    if D["state"] == "applied":
        return {"case_id": D["case_id"], "rev": D["rev"], "action": D["action"], "decision_id": D["_id"],
                "state": "closed" if D["action"] in policy.CLOSING else "open", "profile_rev": D["profile_rev_after"]}
    if D["state"] == "aborted":
        raise Refused(409, "restricted_by_policy" if D.get("abort_reason") == "restricted_by_policy"
                      else "subject_changed" if D.get("abort_reason") == "subject_changed" else "case_changed")
    return await _complete(d, D, hooks)


# ---------------------------------------------------------------- the reconciler (D-77)
def _todo(older_than: timedelta) -> dict:
    return {"state": "prepared", "at": {"$lte": clock() - older_than}}


async def has_todo(d, older_than: timedelta = CLAIM_TTL) -> bool:
    return await d[DECISIONS].find_one(_todo(older_than), {"_id": 1}) is not None


async def paused(d) -> bool:
    from modules.platform_events import ops  # noqa: PLC0415 - the one pause registry (`ops pause safety_actions`)
    return KIND in await ops.paused(d)


async def reconcile_once(d, holder: str, *, ttl: float = 30.0, older_than: timedelta = CLAIM_TTL,
                         limit: int = RECONCILE_LIMIT, hooks: dict | None = None) -> dict:
    """One pass over `prepared` intents older than the claim TTL. Idle (nothing old enough, or paused), it only
    reads; otherwise it takes its own lease for the pass. Reasons stay IDs-only codes."""
    from modules.platform_events import leases  # noqa: PLC0415
    if await paused(d):
        return {"paused": 1}
    if not await has_todo(d, older_than):
        return {}
    lease = await leases.grant(d, KIND, holder, ttl)
    if lease is None:
        return {"no_lease": 1}
    stats: dict[str, int] = {}
    try:
        async for D in d[DECISIONS].find(_todo(older_than)).sort("at", 1).limit(limit):
            try:
                await _complete(d, D, hooks)
                k = "completed"
            except Refused:
                k = "aborted"
            stats[k] = stats.get(k, 0) + 1
    finally:
        await leases.release(d, lease)
    return stats


def main(argv=None) -> int:
    """Test and crash CLI (test databases only): `--case/--staff/--body/--key` applies one action, `--reconcile` runs
    one reconciler pass (`--older-than 0`); `--crash-at P` SIGKILLs this process right after write point P."""
    import argparse  # noqa: PLC0415
    import asyncio  # noqa: PLC0415
    import json  # noqa: PLC0415
    import os  # noqa: PLC0415
    import signal  # noqa: PLC0415

    from motor.motor_asyncio import AsyncIOMotorClient  # noqa: PLC0415

    from modules.platform_events.relay import TEST_DB  # noqa: PLC0415
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", required=True)
    ap.add_argument("--case")
    ap.add_argument("--staff")
    ap.add_argument("--role", default="lead")
    ap.add_argument("--body")
    ap.add_argument("--key")
    ap.add_argument("--reconcile", action="store_true")
    ap.add_argument("--older-than", type=float, default=CLAIM_TTL.total_seconds())
    ap.add_argument("--appeal", action="store_true")  # T20 P2a2-2: --case is an appeal case, --body a decision
    ap.add_argument("--crash-at", choices=sorted(set(CRASH_POINTS) | {"unlocked", "legal_hold"}))
    a = ap.parse_args(argv)
    if not TEST_DB.match(a.db) or os.environ.get("DB_NAME") != a.db:
        print("refused: the actions CLI runs only on a test database (DB_NAME must be it)")
        return 2
    hooks = {a.crash_at: lambda: os.kill(os.getpid(), signal.SIGKILL)} if a.crash_at else None

    async def run():
        client = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True)
        try:
            d = client[a.db]
            if a.reconcile:
                print(await reconcile_once(d, "actions-cli", older_than=timedelta(seconds=a.older_than),
                                           hooks=hooks))
            elif a.appeal:
                from . import appeal_decisions  # noqa: PLC0415
                print(await appeal_decisions.decide(d, {"_id": a.staff, "role": a.role, "scope": "platform"}, a.case,
                                                    json.loads(a.body), a.key, hooks))
            else:
                print(await apply(d, {"_id": a.staff, "role": a.role, "scope": "platform"}, a.case, json.loads(a.body), a.key, hooks))
        finally:
            client.close()
    asyncio.run(run())
    return 0


def providers_utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


if __name__ == "__main__":
    from pathlib import Path

    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
    raise SystemExit(main())
