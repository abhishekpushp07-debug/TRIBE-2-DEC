"""Backfill worker process for T10-A (scratch DB only). usage: run|resume|loop SLUG COLL WINDOW [BUDGET]"""
import json
import sys

sys.path.insert(0, "/app/backend")
sys.path.insert(0, "/app/backend/e1_tests")
import t10  # noqa: E402
from modules.platform_schema import ledger, runner  # noqa: E402


def main():
    cmd, slug, coll, window = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
    budget = float(sys.argv[5]) if len(sys.argv) > 5 else None
    kw = {"budget_ms": budget} if budget is not None else {}

    async def go(d):
        if cmd == "loop":  # keep backfilling until a stop marker exists (latency measurement)
            n, out = 0, []
            while not await d.tscheck_stop.find_one({"_id": "stop"}):
                n += 1
                m = t10.mig(f"{slug}_{n}", coll, window)
                await d[coll].update_many({}, {"$unset": {"schema_v": 1, "security_state": 1}})
                await ledger.sync(d, (m,))
                out.append((await runner.run_one(d, m, **kw))["state"])
            return {"loops": n, "states": out}
        m = t10.mig(slug, coll, window)
        await ledger.sync(d, (m,))
        if cmd == "run":
            return await runner.run_one(d, m, **kw)
        return await runner.resume(d, m, **kw)
    print(json.dumps(t10.arun(go), default=str))


main()
