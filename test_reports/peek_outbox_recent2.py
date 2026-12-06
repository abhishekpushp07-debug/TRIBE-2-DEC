import sys
sys.path.insert(0, "/app/backend/e1_tests"); sys.path.insert(0, "/app/backend")
import devhelp
from datetime import datetime, timezone, timedelta
from collections import Counter

async def m(d):
    since = datetime.now(timezone.utc) - timedelta(minutes=15)
    rows = [x async for x in d.events_outbox.find({"at": {"$gte": since}}, {"type": 1, "entity_id": 1, "at": 1, "source": 1}).sort("at", 1)]
    print("now", datetime.now(timezone.utc).strftime("%H:%M:%S"))
    byent = {}
    for r in rows:
        byent.setdefault(r["entity_id"], []).append((r["at"].strftime("%H:%M:%S"), r["type"], r.get("source")))
    for e, v in byent.items():
        print(e[:4], len(v), v[0], v[-1], Counter(t for _, t, _ in v))
devhelp.run(m)
