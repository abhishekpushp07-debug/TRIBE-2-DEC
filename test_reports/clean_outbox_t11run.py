import sys
sys.path.insert(0, "/app/backend/e1_tests"); sys.path.insert(0, "/app/backend")
import devhelp
from datetime import datetime, timezone, timedelta

# Remove outbox rows from the e1_tests T11 regression run (window 21:57:30-21:58:30 UTC), entities already deleted.
async def m(d):
    lo = datetime.now(timezone.utc).replace(hour=21, minute=57, second=30, microsecond=0)
    hi = lo + timedelta(minutes=1)
    rows = [x async for x in d.events_outbox.find({"at": {"$gte": lo, "$lt": hi}}, {"_id": 1, "entity_id": 1, "type": 1})]
    mine = [r["_id"] for r in rows if not await d.accounts.find_one({"_id": r["entity_id"]}, {"_id": 1})]
    print("rows in window", len(rows), "deleting", len(mine), [r["type"] for r in rows])
    print("deleted", (await d.events_outbox.delete_many({"_id": {"$in": mine}})).deleted_count)
    print("dlq open", await d.events_dlq.count_documents({"state": "open"}),
          "paused", [x["_id"] async for x in d.events_control.find({"paused": True})])
devhelp.run(m)
