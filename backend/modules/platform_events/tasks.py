"""Attempt-scoped output (Tribe 13 P3, CS-165; REQ-11).

An attempt works under a lease `(slot, fence)` and does not write its result straight onto the task. Instead:

1. **stage:** it writes the result to `events_staged` as `{_id: "<task>@<slot>#<fence>", task, kind, slot, fence,
   result, staged_at}`;
2. **publish:** only while its lease is still live. It applies the result to the task with one compare-and-set whose
   filter names the attempt's own claim `(lease slot, fence)` and the task's current state. A newer attempt has
   replaced that claim on the task, so a stale attempt's publish matches nothing, even when it passed the liveness
   read just before its lease ran out;
3. **clean:** a live publish deletes every stage of the task, its own and any stale one. A rejected attempt deletes
   its own stage at once. A stage orphaned by a crash between stage and publish is swept by the next pass that finds
   one (`sweep`), so idle passes stay read-only.

So only the live attempt's output is ever published (the CS-165 race: a lease ages out while the old worker keeps
going and a new one completes). Each step is one single-document write, which suits the standalone preview server.
"""
from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone

from .leases import MAX_TTL_S, Lease, live

STAGED = "events_staged"


def _now() -> datetime:
    return datetime.now(timezone.utc)


async def publish(d, collection: str, task_id: str, lease: Lease, expect: dict, result: dict,
                  inc: dict | None = None) -> bool:
    """Stage `result`, then publish it onto the task if `lease` still owns it and the task is in state `expect`."""
    sid = f"{task_id}@{lease.slot}#{lease.fence}"
    await d[STAGED].update_one({"_id": sid}, {"$set": {"task": task_id, "kind": lease.kind, "slot": lease.slot,
                                                      "fence": lease.fence, "result": result, "staged_at": _now()}},
                               upsert=True)
    if not await live(d, lease.slot, lease.fence):  # my lease ran out: never publish, even if no one took over yet
        await d[STAGED].delete_one({"_id": sid})
        return False
    update = {"$set": result}
    if inc:
        update["$inc"] = inc
    r = await d[collection].update_one({"_id": task_id, "lease": lease.slot, "claim": lease.fence, **expect}, update)
    if r.matched_count:
        await d[STAGED].delete_many({"_id": {"$regex": f"^{re.escape(task_id)}@"}})  # mine and any stale attempt's
        return True
    await d[STAGED].delete_one({"_id": sid})  # rejected by its fence: cleaned at once
    return False


async def sweep(d, kind: str) -> int:
    """Remove stages orphaned by a crashed attempt (older than the longest lease). It reads before it writes."""
    cutoff = _now() - timedelta(seconds=2 * MAX_TTL_S)
    if not await d[STAGED].find_one({"kind": kind, "staged_at": {"$lt": cutoff}}, {"_id": 1}):
        return 0
    return (await d[STAGED].delete_many({"kind": kind, "staged_at": {"$lt": cutoff}})).deleted_count
