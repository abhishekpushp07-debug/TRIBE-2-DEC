"""Read-model projections where the newest privacy wins (Tribe 15 P5, CS-221; REQ-49..REQ-51).

`apply(proj, entity_id, rev, state, audience)` is the one way a projection row changes:
- **Newer only.** An update applies only if `rev` is newer than the row's stored rev for its family, by one
  compare-and-set per entity (`update_one` with the rev in the filter; a lost insert race retries the same CAS once).
  Replaying the same rev changes nothing (idempotent).
- **Restriction wins.** If the restriction watermark covers the update (`state["at"]` at or before it), or the update
  itself is `restricted`, the row becomes restricted: its value fields are withheld (None) and its revs only move up
  (`$max`). A restricted row is sticky: a later broader-audience update, older or newer, never widens it; it only
  moves the rev up, so the final row is the same in any delivery order. `on_restricted` marks the row as soon as an
  operator sets a restriction.

Revs come in families: identity's lock events carry `security_version`, its method events `identities_version`
(producer.with_event), so `rev` is stored per family (`rev.security`, `rev.identities`).

The first projection is `contracts_proj_security_state` (ids_only): one row per account with `rev`, `locked`,
`method_count`, `last_event_at`, `audience` and `restricted`. It is fed by the `security_state` consumer
(platform_events/security_state.py) and rebuilt by `ops projection rebuild` (`rebuild` below).
"""
from __future__ import annotations

import time
from dataclasses import dataclass
from datetime import datetime, timezone

from pymongo.errors import DuplicateKeyError

SECURITY_STATE = "contracts_proj_security_state"
AUDIT = "contracts_proj_audit"
AUDIENCES = ("ids_only", "restricted")  # broad to narrow
FAMILY = {"identity.account_locked": "security", "identity.account_unlocked": "security",
          "identity.method_added": "identities", "identity.method_removed": "identities"}


@dataclass(frozen=True)
class Spec:
    name: str
    collection: str
    consumer: str
    fields: tuple[str, ...]


PROJECTIONS = {"security_state": Spec("security_state", SECURITY_STATE, "security_state", ("locked", "method_count"))}


@dataclass(frozen=True)
class Proj:
    """A projection bound to a database (and, for a rebuild, to its shadow collection)."""
    d: object
    spec: Spec
    collection: str

    @classmethod
    def of(cls, d, name: str = "security_state", collection: str | None = None) -> "Proj":
        spec = PROJECTIONS[name]
        return cls(d, spec, collection or spec.collection)


def _utc(t: datetime) -> datetime:
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def _max(field: str, v):
    return {"$max": [{"$ifNull": [f"${field}", v]}, v]}


def _restricted_set(spec: Spec, at=None, rf=None, rev=None) -> list[dict]:
    s = {"restricted": True, "audience": "restricted", **{k: None for k in spec.fields}}
    if rf:
        s[rf] = _max(rf, rev)
    if at is not None:
        s["last_event_at"] = _max("last_event_at", at)
    return [{"$set": s}]


async def covered(d, entity_id: str, at: datetime) -> bool:
    """The watermark covers `at`, or (T18 P3b-3) the entity is an erased account: the row never widens again."""
    from modules.identity import public as identity_public  # noqa: PLC0415
    doc = await d["events_restrictions"].find_one({"_id": entity_id}, {"watermark": 1})
    if not doc:  # erasure always sets the watermark first (stage 2), so no watermark means not erased
        return False
    return _utc(at) <= _utc(doc["watermark"]) or bool(await identity_public.erased(d, [entity_id]))


async def apply(proj: Proj, entity_id: str, rev: int, state: dict, audience: str, *, family: str = "rev") -> str:
    """Returns `applied`, `restricted`, `kept_restricted` (a broad update on a restricted row: rev only) or `stale`."""
    if audience not in AUDIENCES:
        raise ValueError("unknown audience")
    coll, at, rf = proj.d[proj.collection], state["at"], f"rev.{family}"
    if audience == "restricted" or await covered(proj.d, entity_id, at):
        await coll.update_one({"_id": entity_id}, _restricted_set(proj.spec, at, rf, rev), upsert=True)
        return "restricted"
    values = {k: {"$literal": state[k]} for k in proj.spec.fields if k in state}
    cas = {"_id": entity_id, "restricted": {"$ne": True}, "$or": [{rf: {"$lt": rev}}, {rf: {"$exists": False}}]}
    upd = [{"$set": {rf: rev, **values, "audience": "ids_only", "restricted": False,
                     "last_event_at": _max("last_event_at", at)}}]
    try:
        await coll.update_one(cas, upd, upsert=True)
        return "applied"
    except DuplicateKeyError:  # the row exists: newer or equal rev, restricted, or a racing first insert
        if (await coll.update_one(cas, upd)).matched_count:
            return "applied"
    kept = await coll.update_one({"_id": entity_id, "restricted": True},
                                 [{"$set": {rf: _max(rf, rev), "last_event_at": _max("last_event_at", at)}}])
    return "kept_restricted" if kept.matched_count else "stale"


async def apply_event(proj: Proj, ev: dict, data_class: str) -> str:
    """One current-version identity.* event into security_state, from the event's fields and identity's public
    lookup only (the P4 gate): `locked` from the lock family's type, `method_count` from identity.public."""
    from modules.identity import public as identity_public  # noqa: PLC0415
    fam = FAMILY[ev["type"]]
    audience = "restricted" if data_class == "restricted" else "ids_only"
    state = {"at": ev["at"]}
    if audience == "ids_only":
        if fam == "security":
            state["locked"] = ev["type"] == "identity.account_locked"
        else:
            state["method_count"] = await identity_public.method_count_for(proj.d, ev["entity_id"])
    return await apply(proj, ev["entity_id"], ev["rev"], state, audience, family=fam)


def on_restricted(db, entity_id: str) -> None:
    """A restriction was set (restrictions.restrict, sync pymongo): every projection row of the entity is restricted at
    once, so a restricted entity is never shown broader while its next event is on the way."""
    for spec in PROJECTIONS.values():
        db[spec.collection].update_one({"_id": entity_id}, _restricted_set(spec), upsert=True)


def _row(doc: dict) -> dict:
    return {k: v for k, v in doc.items() if k != "updated_at"}


async def compare(d, live: str, shadow: str, limit: int = 20) -> dict:
    a = {x["_id"]: _row(x) async for x in d[live].find({})}
    b = {x["_id"]: _row(x) async for x in d[shadow].find({})}
    only_live, only_shadow = sorted(set(a) - set(b)), sorted(set(b) - set(a))
    different = sorted(k for k in set(a) & set(b) if a[k] != b[k])
    return {"live": len(a), "rebuilt": len(b), "only_live": len(only_live), "only_rebuilt": len(only_shadow),
            "different": len(different), "entities": (only_live + only_shadow + different)[:limit],
            "equal": not (only_live or only_shadow or different)}


async def rebuild(d, name: str, operator: str, reason: str, *, dry_run: bool = False, holder: str = "ops:rebuild",
                  wait_s: float = 15.0) -> dict:
    """REQ-51: rebuild from the outbox into a shadow collection by the same `apply_event` as live, compare, then swap
    atomically (renameCollection with dropTarget) or, on a dry run, report the differences only. The projection
    consumer's lease is held throughout, so live application never interleaves with the rebuild."""
    from modules.platform_events import leases  # noqa: PLC0415
    from modules.platform_events.restrictions import check_operator  # noqa: PLC0415
    from .adapters import as_current  # noqa: PLC0415
    check_operator(operator, reason)
    if name not in PROJECTIONS:
        raise SystemExit("refused: unknown projection")
    spec, t0 = PROJECTIONS[name], time.monotonic()
    lease = None
    while lease is None:
        lease = await leases.grant(d, spec.consumer, holder, 60)
        if lease is None and time.monotonic() - t0 > wait_s:
            raise SystemExit("refused: the projection consumer is busy; try again")
        if lease is None:
            import asyncio  # noqa: PLC0415
            await asyncio.sleep(0.5)
    shadow = f"{spec.collection}__shadow"
    counts = {"events": 0, "skipped_unadaptable": 0, "restricted_entities": 0}
    try:
        await d[shadow].drop()
        await d.create_collection(shadow)
        sp = Proj(d, spec, shadow)
        async for r in d["events_restrictions"].find({}, {"_id": 1}):
            await d[shadow].update_one({"_id": r["_id"]}, _restricted_set(spec), upsert=True)
            counts["restricted_entities"] += 1
        rows = d["events_outbox"].find({"type": {"$in": list(FAMILY)}}).sort([("entity_id", 1), ("at", 1)])
        async for row in rows:
            cur, cls, diag = as_current(row)
            if diag:
                counts["skipped_unadaptable"] += 1
                continue
            await apply_event(sp, cur, cls)
            counts["events"] += 1
        diff = await compare(d, spec.collection, shadow)
        swapped = False
        if dry_run:
            await d[shadow].drop()
        else:
            await d.client.admin.command("renameCollection", f"{d.name}.{shadow}",
                                         to=f"{d.name}.{spec.collection}", dropTarget=True)
            swapped = True
    finally:
        await leases.release(d, lease)
    out = {"projection": name, "dry_run": dry_run, "swapped": swapped, **counts, "diff": diff,
           "duration_s": round(time.monotonic() - t0, 3)}
    await d[AUDIT].insert_one({**out, "operator": operator, "reason": reason, "at": datetime.now(timezone.utc)})
    return out
