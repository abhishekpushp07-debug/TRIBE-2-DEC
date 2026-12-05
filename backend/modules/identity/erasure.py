"""The erase runner (Tribe 18 P3b-1, CS-024; REQ-112/114, Q-6; D-65). Identity owns it.

- **Trigger:** `identity_deletions` rows with `state: pending` and `effective_at <= now`. One compare-and-set moves a
  row to `erasing` (`deletion.cancel` only matches `pending`, so cancel is refused from then on) and opens its case.
- **The case, `identity_erasure_cases`:** `_id` = account ID. `stage` is the last stage completed (0..8), and
  `stages.<n>` records what that stage purged, retained-restricted and held. IDs and counts only, never personal data.
- **Each stage** does its (idempotent) work, then moves `stage` from N-1 to N with a compare-and-set. A kill at any
  point resumes at the recorded stage, and re-running a done stage changes nothing.
- **Stages:** 1 sessions and sign-in identities; 2 the restriction watermark; 3-6 storage, profile, projection and
  relationships are **deferred** to P3b-2 (recorded as deferred no-ops); 7 the `identity_erasures` register;
  8 close the case.
- **No notices:** nothing here emits an event, and the deletion row's own notice events end with the request and
  cancel (P3a).
- **Gate:** the flag `identity.erasure`, with an `erasure` lease (1 slot). An idle pass writes nothing.
"""
from __future__ import annotations

import asyncio
import os
import socket
from datetime import datetime, timezone

from modules.platform_events import leases, ops, restrictions
from modules.platform_flags import store as flag_store
from modules.platform_flags.evaluate import Context, evaluate
from modules.platform_flags.guard import environment
from modules.platform_flags.registry import MIN_APP_VERSION

from . import deletion, devices

CASES, REGISTER = "identity_erasure_cases", "identity_erasures"
FLAG, KIND, TTL_S = "identity.erasure", "erasure", 60.0
AUDIT_RETENTION_DAYS = 400  # security audit rows (IDs only) stay restricted this long, then T16-style disposal
STAGES = 8
DEFERRED = {3: "storage", 4: "profile", 5: "projection", 6: "relationships"}  # P3b-2
RUNNER = "erasure-runner"
KILL_AT = "ERASURE_KILL_AT"  # tests only (Q-6): "<stage>" kills -9 after that stage's work, before its CAS


def clock() -> datetime:
    return datetime.now(timezone.utc)


def _sync_db():
    """`restrictions.restrict/settle` take a sync pymongo db (the operator CLI's)."""
    from pymongo import MongoClient  # noqa: PLC0415
    c = MongoClient(os.environ["MONGO_URL"], serverSelectionTimeoutMS=5000, tz_aware=True)
    return c, c[os.environ.get("IDENTITY_DB_NAME") or os.environ["DB_NAME"]]


async def flag_on() -> bool:
    try:  # unavailable flags mean off
        ctx = Context(environment=environment(), campus=None, app_version=MIN_APP_VERSION, account=None)
        return evaluate(FLAG, ctx, await flag_store.snapshot(), clock())
    except Exception:  # noqa: BLE001
        return False


# ------------------------------------------------------------------------------------------------- the stages
async def _stage1(d, acc: str) -> dict:
    """Sessions and refresh tokens revoked; sign-in identities and backup emails removed; the account's email field
    unset and its primary identity replaced by an ID-only tombstone (the index is unique, not sparse), so the same address later signs up as a brand-new account (a new ID, no link)."""
    revoked = await devices.end_others(d, acc, "")
    removed = (await d.identity_identities.delete_many({"account_id": acc})).deleted_count
    await d.identity_accounts.update_one({"_id": acc}, {"$unset": {"email": ""},
                                                        "$set": {"status": "erased", "primary_identity": f"erased:{acc}"}})
    return {"purged": {"sessions_revoked": revoked, "identities_removed": removed, "account_email": 1},
            "retained_restricted": {"identity_accounts": "the ID-only tombstone (status erased)"}}


async def _stage2(d, acc: str) -> dict:
    """The T14 restriction watermark (reason erasure). `restrict` settles queued work and marks the projection
    restricted (T15 P5). On a resume it only settles again: a second `restrict` would add a second audit entry."""
    def go():
        c, sdb = _sync_db()
        try:
            doc = sdb[restrictions.RESTRICTIONS].find_one({"_id": acc}, {"watermark": 1, "reason": 1, "by": 1})
            if doc and doc.get("reason") == "erasure" and doc.get("by") == RUNNER:
                return restrictions.settle(sdb, acc, doc["watermark"]), False
            restrictions.restrict(sdb, acc, "erasure", RUNNER)
            return {}, True
        finally:
            c.close()
    settled, set_now = await asyncio.to_thread(go)
    return {"purged": {"watermark_set": int(set_now), "events_settled": settled.get("settled", 0)},
            "retained_restricted": {"events_restrictions": "the watermark (IDs only)",
                                    "identity_audit": f"security audit rows, IDs only, {AUDIT_RETENTION_DAYS} days"}}


async def _stage7(d, acc: str) -> dict:
    await d[REGISTER].update_one({"_id": acc}, {"$setOnInsert": {"account_id": acc, "erased_at": clock()}}, upsert=True)
    return {"purged": {}, "retained_restricted": {REGISTER: "account ID and erased_at only, kept for ever"}}


async def _stage8(d, acc: str) -> dict:
    """Close the case. The deletion row moves erasing -> erased only after this CAS lands (see `erase`), so a kill
    here resumes into the same close."""
    return {"purged": {}, "closed": True}


def _deferred(n: int):
    async def stage(d, acc: str) -> dict:
        return {"deferred": DEFERRED[n], "note": "P3b-2"}
    return stage


RUN = {1: _stage1, 2: _stage2, **{n: _deferred(n) for n in DEFERRED}, 7: _stage7, 8: _stage8}


def _kill_hook(n: int) -> None:
    if os.environ.get(KILL_AT) == str(n):
        os.kill(os.getpid(), 9)


# ------------------------------------------------------------------------------------------------- the runner
async def claim(d, now: datetime) -> list[str]:
    """Due rows: one compare-and-set pending -> erasing each, and the case opened. Already-erasing rows (a resume)
    are returned too."""
    out = []
    async for doc in d[deletion.DELETIONS].find({"state": "pending", "effective_at": {"$lte": now}}, {"rev": 1}):
        r = await d[deletion.DELETIONS].update_one({"_id": doc["_id"], "state": "pending", "rev": doc["rev"]},
                                                   {"$set": {"state": "erasing", "erasing_at": now}, "$inc": {"rev": 1}})
        if r.modified_count:
            await d[CASES].update_one({"_id": doc["_id"]}, {"$setOnInsert": {"stage": 0, "opened_at": now,
                                                                            "stages": {}}}, upsert=True)
    async for doc in d[deletion.DELETIONS].find({"state": "erasing"}, {"_id": 1}):
        out.append(doc["_id"])
    return out


async def erase(d, acc: str) -> int:
    """Run (or resume) one account's stages from the recorded stage. Returns the final stage."""
    case = await d[CASES].find_one({"_id": acc})
    if case is None:  # claimed by a run that died before opening the case
        await d[CASES].update_one({"_id": acc}, {"$setOnInsert": {"stage": 0, "opened_at": clock(), "stages": {}}},
                                  upsert=True)
        case = await d[CASES].find_one({"_id": acc})
    stage = case["stage"]
    while stage < STAGES:
        n = stage + 1
        record = await RUN[n](d, acc)
        _kill_hook(n)
        r = await d[CASES].update_one({"_id": acc, "stage": stage},
                                      {"$set": {"stage": n, f"stages.{n}": {**record, "at": clock()},
                                                **({"closed_at": clock()} if n == STAGES else {})}})
        if not r.modified_count:  # another runner moved it: re-read and continue from there
            stage = (await d[CASES].find_one({"_id": acc}, {"stage": 1}))["stage"]
            continue
        stage = n
    await d[deletion.DELETIONS].update_one({"_id": acc, "state": "erasing"},
                                           {"$set": {"state": "erased", "erased_at": clock()}})
    return stage


async def run_pass(d, now: datetime | None = None) -> dict:
    """One pass: flag, then any due or resuming account, under the `erasure` lease. Idle: no writes at all."""
    now = now or clock()
    if not await flag_on():
        return {"ran": False, "reason": "flag_off"}
    if KIND in await ops.paused(d):  # `ops pause erasure` (T13/T14), a read only
        return {"ran": False, "reason": "paused"}
    due = await d[deletion.DELETIONS].find_one({"$or": [{"state": "pending", "effective_at": {"$lte": now}},
                                                        {"state": "erasing"}]}, {"_id": 1})
    if due is None:
        return {"ran": False, "reason": "idle"}
    lease = await leases.grant(d, KIND, f"{socket.gethostname()}:{os.getpid()}", TTL_S)
    if lease is None:
        return {"ran": False, "reason": "lease_held"}
    try:
        done = {acc: await erase(d, acc) for acc in await claim(d, now)}
    finally:
        await leases.release(d, lease)
    return {"ran": True, "erased": sorted(done)}
