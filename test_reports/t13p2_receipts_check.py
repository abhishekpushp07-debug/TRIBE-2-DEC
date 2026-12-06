# Read-only check of events_receipts on the preview DB (T13 P2): no '@' in non-time fields, allowed keys only.
import os
from datetime import datetime
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv("/app/backend/.env")
ALLOWED = {"_id", "consumer", "event_id", "entity_id", "type", "rev", "status", "attempt", "created_at", "holder",
           "claim", "claim_until", "updated_at", "reason", "called_at", "sent_at", "next_at"}
db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
n, bad = 0, []
stats = {}
for d in db.events_receipts.find():
    n += 1
    stats[(d.get("status"), d.get("reason"))] = stats.get((d.get("status"), d.get("reason")), 0) + 1
    extra = set(d) - ALLOWED
    if extra:
        bad.append((d["_id"], "extra keys", sorted(extra)))
    for k, v in d.items():
        if not isinstance(v, datetime) and "@" in str(v):
            bad.append((d["_id"], "@ in", k))
    if d["_id"] != f"security_notice:{d.get('event_id')}" or d.get("consumer") != "security_notice":
        bad.append((d["_id"], "id/consumer mismatch"))
print("receipts:", n, "stats:", stats)
print("indexes:", list(db.events_receipts.index_information()))
print("violations:", bad or "none")
# outbox rows still holding open todo for this consumer
print("open todo:", db.events_outbox.count_documents({"todo": "security_notice"}) if "events_outbox" in db.list_collection_names() else "no events_outbox")
print("collections:", [c for c in db.list_collection_names() if "event" in c or "outbox" in c])
