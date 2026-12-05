"""Reconcile incomplete uploads (Tribe 16 P3, CS-177; REQ-73..REQ-75; Q-5, Q-9).

- **Abandon (REQ-73):** a `reserved` asset past its grant deadline whose send claim is missing or expired moves to
  `abandoned` in one compare-and-set. The pin needs the same asset `reserved` with its claim still live
  (`uploads.CLAIM_LEASE`), so an upload in flight is never touched, and a provider "success" after abandonment
  never revives the asset (REQ-74).
- **Orphans:** a `ready` asset with recorded attempts other than its pinned path (earlier failed or timed-out tries).
- **Shred and residue:** data keys exist in memory only until the pin (P1), so the only key that can ever be in
  Mongo is the pinned one. Abandoned assets have none, and an orphan attempt's key was never stored. Shredding
  `$unset`s any wrapped key and nonce that might be present. Every recorded attempt path that is not the live pinned
  object is provider residue: ciphertext with no key. Only counts and bytes are recorded, never paths, in the case.
- **Cases (REQ-75):** `storage_reconcile` `{_id: "<kind>:<asset>", kind, asset_id, purpose, state, residue_objects,
  residue_bytes, checks}`. A case stays `pending` until a fresh Mongo read confirms the shred: no key material is
  left for the residue, and a decrypt attempt with whatever is left fails. Then it is `closed`. A crash in between
  leaves it `pending`, and the next pass finishes it.
- **Sweeper:** `tick()` only reads while idle. It runs only when `platform.storage_uploads` is on and the
  `storage_sweeper` kind is not paused, and only takes the T13/T14 lease (kind `storage_sweeper`, 1 slot) when there
  is work.
"""
from __future__ import annotations

import asyncio
import logging
import os
import socket
from datetime import datetime, timezone

from modules.platform_events import leases
from modules.platform_events.ops import paused

from . import crypto, uploads
from .uploads import ASSETS

CASES = "storage_reconcile"
KIND, LEASE_TTL_S, SWEEP_EVERY_S, ALARM_AGE_S = "storage_sweeper", 30.0, 60.0, 3600.0
FLAG = "platform.storage_uploads"
log = logging.getLogger(__name__)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def due(now: datetime) -> dict:
    return {"state": "reserved", "deadline": {"$lt": now},
            "$or": [{"claim": {"$exists": False}}, {"claim.until": {"$lt": now}}]}


ORPHANS = {"state": "ready", "orphans": {"$exists": False}, "attempts.1": {"$exists": True}}
PENDING = {"reconcile": "pending"}


def _residue(a: dict) -> list[dict]:
    live = (a.get("pinned") or {}).get("path") if a.get("state") == "ready" else None
    return [x for x in a.get("attempts", []) if x["path"] != live]


async def has_work(d, now: datetime | None = None) -> bool:
    now = now or _now()
    for flt in (PENDING, due(now), ORPHANS):
        if await d[ASSETS].find_one(flt, {"_id": 1}):
            return True
    from . import disposition  # noqa: PLC0415  P6: disposition runs in the same pass and lease
    return await disposition.has_work(d, now)


async def plan(d, now: datetime | None = None) -> dict:
    """What a pass would do, from reads only."""
    now = now or _now()
    out = {"abandon": 0, "orphans": 0, "pending": 0, "residue_objects": 0, "residue_bytes": 0}
    for key, flt in (("abandon", due(now)), ("orphans", ORPHANS), ("pending", PENDING)):
        async for a in d[ASSETS].find(flt, {"attempts": 1, "state": 1, "pinned.path": 1}):
            out[key] += 1
            r = _residue(a)
            out["residue_objects"] += len(r)
            out["residue_bytes"] += sum(x.get("bytes", 0) for x in r)
    return out


async def abandon(d, aid: str, now: datetime | None = None) -> bool:
    now = now or _now()
    r = await d[ASSETS].update_one({"_id": aid, **due(now)}, {"$set": {"state": "abandoned", "abandoned_at": now,
                                                                      "reconcile": "pending"}})
    return r.modified_count == 1


def _key_material(a: dict, kind: str) -> bool:
    if kind == "abandoned":
        p = a.get("pinned") or {}
        return bool(p.get("wrapped_key") or p.get("nonce"))
    return any(set(x) - {"path", "bytes", "at"} for x in _residue(a))  # an attempt never carries a key


def _decrypt_fails(a: dict) -> bool:
    p = a.get("pinned") or {}
    try:  # with whatever key material is left; abandoned assets have none, so this cannot succeed
        crypto.open_(b"\x00" * 32, p["nonce"], p["wrapped_key"], p["kid"], a["_id"], p.get("rev", 1))
    except Exception:  # noqa: BLE001
        return True
    return False


async def settle(d, aid: str) -> str:
    """Open (or resume) the asset's case, shred, confirm from Mongo, close. Returns the case state."""
    a = await d[ASSETS].find_one({"_id": aid})
    kind = "abandoned" if a["state"] == "abandoned" else "orphans"
    r = _residue(a)
    cid = f"{kind}:{aid}"
    opened = await d[CASES].update_one({"_id": cid}, {"$setOnInsert": {
        "kind": kind, "asset_id": aid, "purpose": a.get("purpose"), "state": "pending", "opened_at": _now(),
        "residue_objects": len(r), "residue_bytes": sum(x.get("bytes", 0) for x in r)}}, upsert=True)
    if opened.upserted_id and r:  # P4: residue counted once, when its case opens
        from . import usage  # noqa: PLC0415
        await usage.count(d, a.get("purpose"), residue_bytes=sum(x.get("bytes", 0) for x in r))
    if kind == "abandoned":
        await d[ASSETS].update_one({"_id": aid, "state": "abandoned"},
                                   {"$unset": {"pinned.wrapped_key": "", "pinned.nonce": ""},
                                    "$set": {"shredded_at": _now()}})
    fresh = await d[ASSETS].find_one({"_id": aid})
    checks = {"no_key_material": not _key_material(fresh, kind),
              "decrypt_fails": _decrypt_fails(fresh) if kind == "abandoned" else not _key_material(fresh, kind)}
    if not all(checks.values()):
        return "pending"
    await d[CASES].update_one({"_id": cid, "state": "pending"}, {"$set": {"state": "closed", "closed_at": _now(),
                                                                          "checks": checks}})
    await d[ASSETS].update_one({"_id": aid}, {"$set": {"reconcile": "closed",
                                                       **({"orphans": "closed"} if kind == "orphans" else {})}})
    return "closed"


async def run_pass(d, limit: int = 500, now: datetime | None = None) -> dict:
    now = now or _now()
    stats = {"abandoned": 0, "orphans": 0, "closed": 0, "pending": 0}
    async for a in d[ASSETS].find(due(now), {"_id": 1}).limit(limit):
        stats["abandoned"] += await abandon(d, a["_id"], now)
    async for a in d[ASSETS].find(ORPHANS, {"_id": 1}).limit(limit):
        r = await d[ASSETS].update_one({"_id": a["_id"], **ORPHANS}, {"$set": {"orphans": "pending",
                                                                               "reconcile": "pending"}})
        stats["orphans"] += r.modified_count
    async for a in d[ASSETS].find(PENDING, {"_id": 1}).limit(limit):
        stats[await settle(d, a["_id"])] += 1
    from . import disposition  # noqa: PLC0415
    stats["disposition"] = await disposition.run_pass(d, now)
    return stats


async def status(d, now: datetime | None = None) -> dict:
    """Counts only (no owner, no path): assets by state, cases, residue, the oldest unreconciled reservation."""
    now = now or _now()
    by_state = {x["_id"]: x["n"] async for x in d[ASSETS].aggregate([{"$group": {"_id": "$state", "n": {"$sum": 1}}}])}
    cases = {x["_id"]: x["n"] async for x in d[CASES].aggregate([{"$group": {"_id": "$state", "n": {"$sum": 1}}}])}
    res = await d[CASES].aggregate([{"$group": {"_id": None, "o": {"$sum": "$residue_objects"},
                                                "b": {"$sum": "$residue_bytes"}}}]).to_list(1)
    oldest = await d[ASSETS].find_one({"state": "reserved", "deadline": {"$lt": now}}, {"deadline": 1},
                                      sort=[("deadline", 1)])
    age = (now - _utc(oldest["deadline"])).total_seconds() if oldest else None
    return {"assets": by_state, "cases": cases,
            "residue": {"objects": res[0]["o"] if res else 0, "bytes": res[0]["b"] if res else 0},
            "oldest_unreconciled_past_deadline_s": round(age, 1) if age is not None else None,
            "alarm": {"reconcile_overdue": age is not None and age > ALARM_AGE_S}}


async def sweeper_on() -> bool:
    from modules.platform_flags import store  # noqa: PLC0415
    from modules.platform_flags.evaluate import Context, evaluate  # noqa: PLC0415
    from modules.platform_flags.guard import environment  # noqa: PLC0415
    from modules.platform_flags.registry import MIN_APP_VERSION  # noqa: PLC0415
    try:  # unavailable flags mean off
        ctx = Context(environment=environment(), campus=None, app_version=MIN_APP_VERSION, account=None)
        return evaluate(FLAG, ctx, await store.snapshot(), _now())
    except Exception:  # noqa: BLE001
        return False


async def tick(d, holder: str) -> dict | None:
    """One sweep. Reads only unless there is work; then under the lease."""
    if not await sweeper_on() or KIND in await paused(d) or not await has_work(d):
        return None
    lease = await leases.grant(d, KIND, holder, LEASE_TTL_S)
    if lease is None:
        return None
    try:
        return await run_pass(d)
    finally:
        await leases.release(d, lease)


async def run_forever() -> None:
    holder = f"{socket.gethostname()}:{os.getpid()}:sweeper"
    while True:
        try:
            await tick(uploads.db(), holder)
        except Exception as e:  # noqa: BLE001 - a failed sweep is retried next time; never crash the app
            log.warning("storage sweeper: %s", type(e).__name__)
        await asyncio.sleep(SWEEP_EVERY_S)
