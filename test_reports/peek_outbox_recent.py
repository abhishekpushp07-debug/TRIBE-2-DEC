import sys
sys.path.insert(0, "/app/backend/e1_tests"); sys.path.insert(0, "/app/backend")
import devhelp
from datetime import datetime, timezone, timedelta

async def m(d):
    since = datetime.now(timezone.utc) - timedelta(minutes=10)
    rows = [x async for x in d.events_outbox.find({"at": {"$gte": since}}, {"type": 1, "entity_id": 1})]
    print(len(rows), [(r["type"], r["entity_id"][:8]) for r in rows])
    for r in rows:
        eid = r["entity_id"]
        live = (await d.accounts.find_one({"_id": eid}, {"_id": 1})) or (await d.safety_reports.find_one({"_id": eid}, {"_id": 1})) \
            or (await d.safety_cases.find_one({"_id": eid}, {"_id": 1}))
        print(r["type"], "entity still exists:", bool(live))
    print("dlq open", await d.events_dlq.count_documents({"state": "open"}), "pending", await d.pending_events.count_documents({}))
devhelp.run(m)
