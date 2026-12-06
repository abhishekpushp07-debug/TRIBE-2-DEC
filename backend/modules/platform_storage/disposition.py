"""Lifecycle: retention, legal holds and crypto-shred disposition (Tribe 16 P6, CS-180; REQ-80..REQ-82; Q-5, Q-10).

- **Retention (purposes.Purpose):** a `revoked` asset is disposed `revoked_retention_days` (avatar: 30) after its
  revoke. A `ready` or `revoked` asset whose owner has a T14 restriction or erasure watermark covering its pin is
  disposed `restricted_retention_days` (avatar: 7) after the watermark. `abandoned` is P3's. A live `ready` asset has
  no limit.
- **Disposition, the one deliberate irreversible path:** (1) mark `disposition: pending`, (2) check the holds again,
  (3) crypto-shred (`$unset pinned.wrapped_key/nonce`), (4) tombstone `state: disposed` with `disposed_reason` and
  `disposed_at`, (5) open a `storage_reconcile` case `disposed:<id>`. Every object path (the pinned one and any
  attempts) is counted as residue once, when the case opens, and the case closes when a fresh read shows no key
  material and decrypt fails (as P3). A crash anywhere leaves `disposition: pending`, and the next pass finishes the
  same steps (all idempotent).
- **Holds (`storage_holds`):** scope `asset`, `owner` or `purpose`, with an optional `until`; they are released by
  an operator. A hold always wins: a held asset is never disposed. **Kinds (T20 P1-R1, D-87):** `legal` (the
  default, and what a hold with no `kind` is) also stops every read (reads.readable); `retain` (`retain()`) stops
  only disposition and crypto-shred, and reads follow normal policy. Any other kind is read as `legal`, so a kind
  this build does not know fails safe; builds before T20 ignore `kind` altogether, which is the same. Due but held:
  an evidence case `storage_cases` `hold_blocks_disposal:<asset>` (ids and counts only) stays open until a later
  pass disposes the asset, cleared as `hold_released` or `hold_expired`.
- Runs inside the P3 sweeper pass (the `storage_sweeper` lease); `has_work` only reads.
"""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from modules.platform_events import restrictions

from .purposes import PURPOSES
from .uploads import ASSETS

HOLDS, CASES = "storage_holds", "storage_cases"
KINDS = ("legal", "retain")
RETAIN = "retain"
LIVE = ("ready", "revoked")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _utc(t):
    return t if t is None or t.tzinfo else t.replace(tzinfo=timezone.utc)


def _active(now: datetime) -> dict:
    return {"released_at": None, "$or": [{"until": None}, {"until": {"$gt": now}}]}


async def holds_for(d, a: dict, now: datetime | None = None) -> list[dict]:
    now = now or _now()
    scopes = [{"scope": "asset", "target": a["_id"]}, {"scope": "owner", "target": a.get("owner")},
              {"scope": "purpose", "target": a.get("purpose")}]
    return [h async for h in d[HOLDS].find({**_active(now), "$and": [{"$or": scopes}]}, {"_id": 1, "until": 1})]


async def read_holds(d, a: dict, now: datetime | None = None) -> list[dict]:
    """The holds that also stop reads: every kind but `retain` (a missing or unknown kind is `legal`)."""
    now = now or _now()
    scopes = [{"scope": "asset", "target": a["_id"]}, {"scope": "owner", "target": a.get("owner")},
              {"scope": "purpose", "target": a.get("purpose")}]
    return [h async for h in d[HOLDS].find({**_active(now), "kind": {"$ne": RETAIN}, "$and": [{"$or": scopes}]},
                                           {"_id": 1, "until": 1})]


async def held(d, a: dict) -> bool:
    """Read-blocking: a legal (or unknown-kind) hold. Disposition checks `holds_for`, which counts every kind."""
    return bool(await read_holds(d, a))


async def _due(d, now: datetime, limit: int = 500) -> list[tuple[str, str]]:
    """(asset id, reason code) for assets past their retention, from reads only."""
    out = []
    for key, p in PURPOSES.items():
        cut = now - timedelta(days=p.revoked_retention_days)
        async for a in d[ASSETS].find({"purpose": key, "state": "revoked", "revoked_at": {"$lt": cut}},
                                      {"_id": 1}).limit(limit):
            out.append((a["_id"], "retention_revoked"))
        live = [a async for a in d[ASSETS].find({"purpose": key, "state": {"$in": list(LIVE)}},
                                                {"owner": 1, "pinned.pinned_at": 1}).limit(5000)]
        marks = await restrictions.watermarks(d, sorted({a["owner"] for a in live}))
        for a in live:
            w = _utc(marks.get(a["owner"]))
            pin = _utc((a.get("pinned") or {}).get("pinned_at"))
            if w and pin and pin <= w and w < now - timedelta(days=p.restricted_retention_days):
                if (a["_id"], "retention_revoked") not in out:
                    out.append((a["_id"], "retention_restricted"))
    return out[:limit]


async def has_work(d, now: datetime | None = None) -> bool:
    now = now or _now()
    if await d[ASSETS].find_one({"disposition": "pending"}, {"_id": 1}):
        return True
    for aid, _ in await _due(d, now, limit=50):
        a = await d[ASSETS].find_one({"_id": aid}, {"owner": 1, "purpose": 1})
        if not await holds_for(d, a, now):
            return True
        if not await d[CASES].find_one({"_id": f"hold_blocks_disposal:{aid}", "state": "open"}, {"_id": 1}):
            return True
    return False


async def _block(d, a: dict, reason: str, hs: list[dict], now: datetime) -> bool:
    cid = f"hold_blocks_disposal:{a['_id']}"
    if await d[CASES].find_one({"_id": cid, "state": "open"}, {"_id": 1}):
        return False  # already open: an idle re-pass writes nothing
    r = await d[CASES].update_one({"_id": cid}, {
        "$set": {"kind": "hold_blocks_disposal", "asset_id": a["_id"], "state": "open", "opened_at": now,
                 "due_reason": reason, "hold_ids": sorted(h["_id"] for h in hs), "holds": len(hs)}}, upsert=True)
    return bool(r.upserted_id or r.modified_count)


async def finish(d, aid: str) -> str:
    """Steps 3-5 for an asset marked pending (also the crash resume). Returns the case state."""
    a = await d[ASSETS].find_one({"_id": aid})
    if await holds_for(d, a):  # a hold placed meanwhile still wins: undo the mark, nothing irreversible yet
        if a.get("state") != "disposed" and "wrapped_key" in (a.get("pinned") or {}):
            await d[ASSETS].update_one({"_id": aid, "disposition": "pending"}, {"$unset": {"disposition": ""}})
            return "held"
    now = _now()
    await d[ASSETS].update_one({"_id": aid, "disposition": "pending"}, {
        "$unset": {"pinned.wrapped_key": "", "pinned.nonce": ""}, "$set": {"shredded_at": now}})
    await d[ASSETS].update_one({"_id": aid, "disposition": "pending", "state": {"$ne": "disposed"}}, {
        "$set": {"state": "disposed", "disposed_from": a["state"], "disposed_at": now}})
    from . import reconcile, usage  # noqa: PLC0415
    objs = [x for x in a.get("attempts", [])]
    opened = await d[reconcile.CASES].update_one({"_id": f"disposed:{aid}"}, {"$setOnInsert": {
        "kind": "disposed", "asset_id": aid, "purpose": a.get("purpose"), "state": "pending", "opened_at": now,
        "reason": a.get("disposed_reason"), "residue_objects": len(objs),
        "residue_bytes": sum(x.get("bytes", 0) for x in objs)}}, upsert=True)
    if opened.upserted_id and objs:
        await usage.count(d, a.get("purpose"), residue_bytes=sum(x.get("bytes", 0) for x in objs))
    fresh = await d[ASSETS].find_one({"_id": aid})
    checks = {"no_key_material": not reconcile._key_material(fresh, "abandoned"),
              "decrypt_fails": reconcile._decrypt_fails(fresh)}
    if not all(checks.values()) or fresh["state"] != "disposed":
        return "pending"
    await d[reconcile.CASES].update_one({"_id": f"disposed:{aid}", "state": "pending"},
                                        {"$set": {"state": "closed", "closed_at": _now(), "checks": checks}})
    await d[ASSETS].update_one({"_id": aid}, {"$unset": {"disposition": ""}})
    blocked = await d[CASES].find_one({"_id": f"hold_blocks_disposal:{aid}", "state": "open"})
    if blocked:
        released = await d[HOLDS].count_documents({"_id": {"$in": blocked["hold_ids"]}, "released_at": {"$ne": None}})
        await d[CASES].update_one({"_id": blocked["_id"]}, {"$set": {
            "state": "cleared", "cleared_at": _now(), "cleared_by": "hold_released" if released else "hold_expired"}})
    return "closed"


async def run_pass(d, now: datetime | None = None) -> dict:
    now = now or _now()
    stats = {"disposed": 0, "blocked_by_hold": 0, "pending": 0}
    for aid, reason in await _due(d, now):
        a = await d[ASSETS].find_one({"_id": aid})
        hs = await holds_for(d, a, now)
        if hs:
            stats["blocked_by_hold"] += await _block(d, a, reason, hs, now)
            continue
        await d[ASSETS].update_one({"_id": aid, "state": {"$in": list(LIVE)}, "disposition": {"$exists": False}},
                                   {"$set": {"disposition": "pending", "disposed_reason": reason}})
    async for a in d[ASSETS].find({"disposition": "pending"}, {"_id": 1}):
        st = await finish(d, a["_id"])
        stats["disposed" if st == "closed" else "pending"] += st in ("closed", "pending")
    return stats


async def hold(d, scope: str, target: str, operator: str, reason: str, until: datetime | None = None,
               kind: str = "legal", hold_id: str | None = None) -> str:
    """Place a hold. With `hold_id` it is an idempotent upsert: placing the same ID again changes nothing and writes
    no second audit row."""
    if kind not in KINDS:
        raise ValueError(f"unknown hold kind: {kind}")
    hid = hold_id or "hold_" + secrets.token_hex(6)
    doc = {"_id": hid, "kind": kind, "scope": scope, "target": target, "operator": operator, "reason": reason,
           "created_at": _now(), "until": until, "released_at": None}
    if hold_id:
        r = await d[HOLDS].update_one({"_id": hid}, {"$setOnInsert": doc}, upsert=True)
        if r.upserted_id is None:
            return hid
    else:
        await d[HOLDS].insert_one(doc)
    await d["storage_audit"].insert_one({"at": _now(), "kind": "hold_placed", "hold": hid, "scope": scope,
                                         "hold_kind": kind, "operator": operator, "reason": reason})
    return hid


async def retain(d, asset_id: str, operator: str, reason: str, until: datetime, hold_id: str) -> str:
    """T20 P1-R1 (D-87): keep an asset from disposition and crypto-shred until `until`, without changing who may read
    it. Idempotent on `hold_id`. Used by safety for `case_evidence`."""
    return await hold(d, "asset", asset_id, operator, reason, until=until, kind=RETAIN, hold_id=hold_id)


async def release(d, hid: str, operator: str, reason: str) -> bool:
    r = await d[HOLDS].update_one({"_id": hid, "released_at": None}, {"$set": {"released_at": _now(),
                                                                             "released_by": operator}})
    await d["storage_audit"].insert_one({"at": _now(), "kind": "hold_released", "hold": hid, "operator": operator,
                                         "reason": reason, "changed": bool(r.modified_count)})
    return bool(r.modified_count)


async def erase_owner(d, owner: str) -> dict:
    """T18 P3b-2 (CS-024), the erase runner's stage 3: every live asset of the owner goes through disposition with
    reason `erasure` (no retention wait). A held asset stays held: recorded in `storage_cases` (`_block`) and in the
    returned record, never read. `finish` is idempotent, so a resume never disposes twice; the counts are read back,
    not accumulated. IDs and counts only."""
    held = []
    async for a in d[ASSETS].find({"owner": owner, "$or": [{"state": {"$in": list(LIVE)}}, {"disposition": "pending"}]}):
        hs = await holds_for(d, a)
        if hs:
            await _block(d, a, "erasure", hs, _now())
            held.append(a["_id"])
            continue
        await d[ASSETS].update_one({"_id": a["_id"], "state": {"$in": list(LIVE)}, "disposition": {"$exists": False}},
                                   {"$set": {"disposition": "pending", "disposed_reason": "erasure"}})
        if await finish(d, a["_id"]) == "held":
            held.append(a["_id"])
    disposed = await d[ASSETS].count_documents({"owner": owner, "state": "disposed", "disposed_reason": "erasure"})
    return {"purged": {"storage_assets_disposed": disposed}, "held": {"storage_assets": sorted(held)}}
