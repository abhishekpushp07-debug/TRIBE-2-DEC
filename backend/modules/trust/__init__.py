"""Tribe 21 P1 (CS-139, REQ-189 to REQ-193, D-98): abuse controls.

- **Capability registry (`CAPABILITIES`):** every member write path declares one key. `trust.check(actor, capability)`
  is the one decision for all of them. `safety.report` is registered and never restrictable (its priority floor).
- **Restrictions (`trust_restrictions`):** written only by the safety `restrict_account` action's effect (intent-first,
  crash-safe: the row's `_id` is the decision ID, so a resume writes it once). Temporary friction, never a ban, a
  sign-out or an erasure. It ends by itself at `until` (decided at read time) or when a lead lifts it (logged).
- **Abuse signals (`trust_abuse_signals`):** IDs, counts and hit times only, one row per kind and account, counted
  over a rolling 24 h (T21 P2, D-100). A sustained
  signal opens one S2 review case through safety (never a restriction: REQ-135, D-16). An IP address is never a
  signal on its own here (Q-2).
- **Publication entitlement (T21 P2, CS-140, REQ-194/195):** `entitlement(actor, action, audience, expected_rev)` is the
  one gate for every publication. Each caller registers an action key (`ACTIONS`); it checks the revision, identity
  state (closing or erased), audience eligibility through `policy.may_set`, blocks where the action has a
  counterparty, moderation state (hidden) and restrictions (`check`), and fails closed (any error denies).
"""
from __future__ import annotations

import time
from datetime import UTC, datetime, timedelta

from modules.platform_api.problems import problem

RESTRICTIONS, SIGNALS = "trust_restrictions", "trust_abuse_signals"
CAPABILITIES = {  # key -> restrictable
    "profile.edit": True, "profile.avatar": True, "safety.appeal": True, "relationships.block_mute": True,
    "safety.report": False,  # never restrictable (REQ-189)
}
RESTRICTABLE = tuple(k for k, v in CAPABILITIES.items() if v)
DURATIONS = {"24h": timedelta(hours=24), "7d": timedelta(days=7), "30d": timedelta(days=30)}
SUSTAINED = {"blocks_received": 21, "report_limit": 3, "upload_rejected": 5}  # count in a rolling 24 h that opens a case
TIMINGS: list[float] = []  # Q-5: seconds per check, kept only while a meter asks (`meter(True)`)
_METER = {"on": False}


def clock() -> datetime:
    return datetime.now(UTC)


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=UTC)


def db():
    from modules.identity.routes import db as app_db  # noqa: PLC0415 - the one app database
    return app_db()


def meter(on: bool) -> None:
    _METER["on"] = on
    TIMINGS.clear()
    E_TIMINGS.clear()


def _active(account: str, now: datetime) -> dict:
    return {"account": account, "lifted_at": None, "until": {"$gt": now}}


async def check(actor: str, capability: str, now: datetime | None = None) -> dict | None:
    """REQ-189/191: None when the actor may use the capability, else `{capability, until}` (the latest end)."""
    if capability not in CAPABILITIES:
        raise KeyError(capability)  # an undeclared write path is a programming error, never a silent allow
    if not CAPABILITIES[capability]:
        return None
    t0 = time.perf_counter()
    rows = [r async for r in db()[RESTRICTIONS].find({**_active(actor, now or clock()), "capabilities": capability},
                                                     {"until": 1})]
    if _METER["on"]:
        TIMINGS.append(time.perf_counter() - t0)
    if not rows:
        return None
    return {"capability": capability, "until": max(_utc(r["until"]) for r in rows)}


def refusal(r: dict):
    """REQ-191: `403 restricted` with the capability and `until`; the caller changes nothing."""
    return problem(403, "restricted", "You can't do this right now.", capability=r["capability"],
                   until=r["until"].isoformat())


async def refuse_if_restricted(actor: str, capability: str):
    r = await check(actor, capability)
    return refusal(r) if r else None


# ---- restrictions: written by the safety action effect only
def validate(body: dict) -> tuple[list[str], str]:
    caps, dur = body.get("capabilities"), body.get("duration")
    if not caps or not isinstance(caps, list) or not set(caps) <= set(RESTRICTABLE) or len(set(caps)) != len(caps):
        raise ValueError("capabilities_unknown")
    if dur not in DURATIONS:
        raise ValueError("duration_unknown")
    return sorted(caps), dur


async def write_restriction(D: dict) -> None:
    """The effect, safe to run again: one row per decision (`_id` = decision ID); `until` is fixed by the intent."""
    await db()[RESTRICTIONS].update_one({"_id": D["_id"]}, {"$setOnInsert": {
        "account": D["subject"], "capabilities": D["capabilities"], "duration": D["duration"], "until": D["until"],
        "reason_code": D["reason_code"], "case_id": D["case_id"], "by": D["staff"], "at": D["at"],
        "lifted_at": None}}, upsert=True)


async def lift(restriction_id: str, by: str, reason: str, now: datetime | None = None) -> dict | None:
    """A lead lifts (or an appeal reversal does). Returns the row, or None when there is nothing active to lift."""
    now = now or clock()
    r = await db()[RESTRICTIONS].find_one_and_update(
        {"_id": restriction_id, "lifted_at": None, "until": {"$gt": now}},
        {"$set": {"lifted_at": now, "lifted_by": by, "lift_reason": reason}}, return_document=True)
    if r is not None:
        await release_head(r["account"], restriction_id)
    return r


async def active(account: str, now: datetime | None = None) -> list[dict]:
    """T21 P4a (REQ-198): the account's active restrictions for the staff console (IDs, capabilities, until only;
    never the staff, the reason or the case), soonest end first. The caller has already passed `access.decide`."""
    return [{"restriction_id": r["_id"], "capabilities": r["capabilities"], "until": _utc(r["until"])}
            async for r in db()[RESTRICTIONS].find(_active(account, now or clock()), {"capabilities": 1, "until": 1})
            .sort([("until", 1), ("_id", 1)])]


async def view(restriction_id: str, now: datetime | None = None) -> dict | None:
    """What a notice shows: capabilities, until, and the state (`active`, `ended` or `lifted`)."""
    r = await db()[RESTRICTIONS].find_one({"_id": restriction_id})
    if r is None:
        return None
    now = now or clock()
    state = "lifted" if r.get("lifted_at") else ("active" if _utc(r["until"]) > now else "ended")
    return {"capabilities": r["capabilities"], "until": _utc(r["until"]), "state": state,
            "lifted_at": r.get("lifted_at")}


# ---- abuse signals (REQ-192; T21 P2 carry D-100.2: a rolling 24 h window, not a UTC day)
WINDOW = timedelta(hours=24)
HITS_KEPT = 100  # more than any sustained level; older hits fall out of the window anyway


async def signal(kind: str, account: str | None, now: datetime | None = None) -> dict | None:
    """Count one signal; IDs and times only. One row per kind and account (`<kind>:<account>`) keeps the hit times
    of the last 24 h; when that rolling count reaches the sustained level, open one S2 review case."""
    if not account or kind not in SUSTAINED:
        return None
    now = now or clock()
    sid = f"{kind}:{account}"
    hits = {"$filter": {"input": {"$concatArrays": [{"$ifNull": ["$hits", []]}, [now]]},
                        "cond": {"$gt": ["$$this", now - WINDOW]}}}
    from pymongo import ReturnDocument  # noqa: PLC0415
    row = await db()[SIGNALS].find_one_and_update({"_id": sid}, [
        {"$set": {"kind": kind, "account": account, "first_at": {"$ifNull": ["$first_at", now]}, "last_at": now,
                  "case_id": {"$ifNull": ["$case_id", None]}, "hits": {"$slice": [hits, -HITS_KEPT]}}},
        {"$set": {"count": {"$size": "$hits"}}}], upsert=True, return_document=ReturnDocument.AFTER)
    if row["count"] >= SUSTAINED[kind] and row.get("case_id") is None:
        from modules.safety import cases  # noqa: PLC0415 - safety owns cases; trust never writes them
        cid = await cases.open_signal_case(db(), account, sid)
        await db()[SIGNALS].update_one({"_id": sid, "case_id": None}, {"$set": {"case_id": cid}})
        row["case_id"] = cid
    return row


# ---- one standing restriction per account (JRN-131: two moderators at once -> one applies, one 409)
HEADS = "trust_restriction_heads"


async def claim_head(account: str, decision: str, until: datetime, now: datetime) -> bool:
    """CAS: this decision becomes the account's standing restriction unless another one stands (not ended)."""
    from pymongo.errors import DuplicateKeyError  # noqa: PLC0415
    try:
        r = await db()[HEADS].update_one(
            {"_id": account, "$or": [{"until": {"$lte": now}}, {"decision": decision}]},
            {"$set": {"decision": decision, "until": until}}, upsert=True)
    except DuplicateKeyError:
        return False
    return bool(r.matched_count or r.upserted_id)


async def release_head(account: str, decision: str) -> None:
    """An aborted or lifted decision no longer stands (a no-op when another decision holds the head)."""
    await db()[HEADS].update_one({"_id": account, "decision": decision}, {"$set": {"until": clock()}})


# ---- publication entitlement (T21 P2, CS-140, REQ-194, REQ-195)
REASONS = ("action_unknown", "revision_missing", "identity_closing", "identity_erased", "audience_unavailable",
           "public_ineligible", "public_no_assent", "blocked", "moderation_hidden", "restricted", "error")
SCOPE_REASONS = ("audience_unavailable", "public_ineligible", "public_no_assent")  # the callers' existing answers
ACTIONS: dict[str, dict] = {}
E_TIMINGS: list[float] = []  # Q-5: seconds per entitlement (check included), kept only while metered


def register(action: str, capability: str, *, blocks: bool = False) -> None:
    """Every publication path registers its key (future posts, comments and chat register here too)."""
    if capability not in CAPABILITIES:
        raise KeyError(capability)
    ACTIONS[action] = {"capability": capability, "blocks": blocks}


register("profile.audience", "profile.edit")  # PATCH /profile/me with an audience change
register("profile.avatar.publish", "profile.avatar")  # POST /profile/me/avatar


class Audience:
    """One intended audience: a `policy` scope, the owner's public assent, the kinds the surface offers, and the
    counterparty (for actions addressed to someone)."""
    __slots__ = ("counterparty", "public_assent", "scope", "selectable")

    def __init__(self, scope, public_assent: bool, selectable, counterparty: str | None = None):
        self.scope, self.public_assent, self.selectable, self.counterparty = \
            scope, public_assent, frozenset(selectable), counterparty


def _deny(reason: str, **extra) -> dict:
    return {"allow": False, "reason": reason if reason in REASONS else "error", **extra}


async def entitlement(actor: str, action: str, audience: list[Audience] | None, expected_rev) -> dict:
    """REQ-194: `{"allow": True, "reason": "allowed"}` or a deny with a reason from `REASONS`. Fails closed."""
    t0 = time.perf_counter()
    try:
        return await _entitlement(actor, action, audience or [], expected_rev)
    except Exception:  # noqa: BLE001 - fail closed: a lookup that errors is a deny, never an allow
        return _deny("error")
    finally:
        if _METER["on"]:
            E_TIMINGS.append(time.perf_counter() - t0)


async def _entitlement(actor, action, audience, expected_rev) -> dict:
    from modules import policy  # noqa: PLC0415
    from modules.policy import providers  # noqa: PLC0415
    spec = ACTIONS.get(action)
    if spec is None:
        return _deny("action_unknown")
    if isinstance(expected_rev, bool) or not isinstance(expected_rev, int) or expected_rev < 0:
        return _deny("revision_missing")
    p = providers.current()
    owner = await providers.owner_facts(actor, p)
    if owner.erased:
        return _deny("identity_erased")
    if owner.closing:
        return _deny("identity_closing")
    for a in audience:
        d = policy.may_set(a.scope, a.public_assent, owner.public_eligible, a.selectable)
        if not d.allow:
            return _deny(d.reason)
        if spec["blocks"] and a.counterparty and await p.relationship.relation(actor, a.counterparty) == "blocked":
            return _deny("blocked")
    if await p.moderation.hidden(actor):
        return _deny("moderation_hidden")
    r = await check(actor, spec["capability"])
    if r:
        return _deny("restricted", capability=r["capability"], until=r["until"].isoformat())
    return {"allow": True, "reason": "allowed"}


def publication_refusal(e: dict):
    """REQ-195: the portable `403 publication_not_allowed` with a reason code from `REASONS`."""
    extra = {k: v for k, v in e.items() if k in ("capability", "until")}
    return problem(403, "publication_not_allowed", "You can't publish this right now.", reason=e["reason"], **extra)
