import sys
sys.path.insert(0, "/app/backend/e1_tests"); sys.path.insert(0, "/app/backend")
import devhelp

async def m(d):
    x = await d.events_outbox.find_one({}, sort=[("at", -1)])
    print(sorted(x.keys()) if x else None)
    if x:
        print({k: x[k] for k in x if k in ("type", "entity_id", "subject", "entity", "aggregate_id")})
    print("outbox", await d.events_outbox.count_documents({}))
    print(sorted(await d.events_outbox.distinct("type")))
    print("pending", await d.pending_events.count_documents({}))
devhelp.run(m)
