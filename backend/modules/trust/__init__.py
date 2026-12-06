"""Tribe 21 P1 (CS-139, REQ-189 to REQ-193, D-98): abuse controls.

- **Capability registry (`CAPABILITIES`):** every member write path declares one key. `trust.check(actor, capability)`
  is the one decision for all of them. `safety.report` is registered and never restrictable (its priority floor).
- **Restrictions (`trust_restrictions`):** written only by the safety `restrict_account` action's effect (intent-first,
  crash-safe: the row's `_id` is the decision ID, so a resume writes it once). Temporary friction, never a ban, a
  sign-out or an erasure. It ends by itself at `until` (decided at read time) or when a lead lifts it (logged).
- **Abuse signals (`trust_abuse_signals`):** IDs and counts only, one row per kind, account and UTC day. A sustained
  signal opens one S2 review case through safety (never a restriction: REQ-135, D-16). An IP address is never a
  signal on its own here (Q-2).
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
SUSTAINED = {"blocks_received": 21, "report_limit": 3, "upload_rejected": 5}  # count in one UTC day that opens a case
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


async def view(restriction_id: str, now: datetime | None = None) -> dict | None:
    """What a notice shows: capabilities, until, and the state (`active`, `ended` or `lifted`)."""
    r = await db()[RESTRICTIONS].find_one({"_id": restriction_id})
    if r is None:
        return None
    now = now or clock()
    state = "lifted" if r.get("lifted_at") else ("active" if _utc(r["until"]) > now else "ended")
    return {"capabilities": r["capabilities"], "until": _utc(r["until"]), "state": state,
            "lifted_at": r.get("lifted_at")}


# ---- abuse signals (REQ-192)
async def signal(kind: str, account: str | None, now: datetime | None = None) -> dict | None:
    """Count one signal; IDs only. When the day's count reaches the sustained level, open one S2 review case."""
    if not account or kind not in SUSTAINED:
        return None
    now = now or clock()
    sid = f"{kind}:{account}:{now:%Y%m%d}"
    row = await db()[SIGNALS].find_one_and_update(
        {"_id": sid}, {"$inc": {"count": 1}, "$set": {"last_at": now},
                       "$setOnInsert": {"kind": kind, "account": account, "first_at": now, "case_id": None}},
        upsert=True, return_document=True)
    if row["count"] >= SUSTAINED[kind] and row.get("case_id") is None:
        from modules.safety import cases  # noqa: PLC0415 - safety owns cases; trust never writes them
        cid = await cases.open_signal_case(db(), account, sid)
        await db()[SIGNALS].update_one({"_id": sid, "case_id": None}, {"$set": {"case_id": cid}})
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
