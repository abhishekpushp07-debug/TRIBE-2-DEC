"""T21 P3 live Q-4 drill on the preview backend's real worker (not part of the suite).

Part A: 50 synthetic revocation entries (fixture subject IDs, no account, no asset), lag from ledger `at` to applied
by the running worker. Part B: `ops pause --kind revocation_fanout`, one entry, a real 6-minute stall with the real
5-minute threshold, then resume; the alarm must fire once and clear once. Every row it wrote is deleted at the end
(ledger rows, their outbox rows and receipts, the drill's alarm row). Prints one JSON line: IDs never, counts only,
and merges it into the P3 evidence (`measure.json`, key `Q-4_live`) with its verdict. The clock is real (wall time).
"""
import asyncio
import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dotenv import load_dotenv  # noqa: E402

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402
from pymongo import MongoClient  # noqa: E402

from modules.platform_events import ops as ev_ops, revocation_fanout as rf  # noqa: E402
from modules.trust import revocations  # noqa: E402

OP, WHY = "E1-T21-P3", "T21 P3 live Q-4 drill: lag and a 6 min stall"
MEASURE = Path(__file__).resolve().parents[2] / "docs/evidence/tribe/phase-021/P3/measure.json"


async def main(stall_s: float):
    name = os.environ.get("IDENTITY_DB_NAME") or os.environ["DB_NAME"]
    client, sync = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True), MongoClient(os.environ["MONGO_URL"],
                                                                                             tz_aware=True)
    d, db, rids, out = client[name], sync[name], [], {}
    tag = str(int(time.time()))
    try:
        assert db.events_control.find_one({"_id": rf.ALARM}) is None, "an alarm row exists before the drill"
        for i in range(50):  # Part A
            rids.append(await revocations.record(d, f"t21p3-live:{tag}:a{i}",
                                                 revocations.entry("hidden", [f"acc_t21p3live_{i:03d}"])))
            await asyncio.sleep(0.1)
        t = time.monotonic()
        while db[rf.LEDGER].count_documents({"_id": {"$in": rids}, "applied.revocation_fanout": {"$exists": True}}) < 50:
            if time.monotonic() - t > 120:
                raise SystemExit("part A: not applied in 120 s")
            await asyncio.sleep(0.5)
        lags = sorted(r["lag_ms"]["revocation_fanout"] / 1000 for r in db[rf.LEDGER].find({"_id": {"$in": rids}}))
        out["A"] = {"n": len(lags), "p50_s": lags[len(lags) // 2], "p95_s": lags[int(0.95 * len(lags))],
                    "max_s": lags[-1]}
        ev_ops.set_paused(db, ["revocation_fanout"], True, OP, WHY)  # Part B
        t0 = time.monotonic()
        rid = await revocations.record(d, f"t21p3-live:{tag}:b", revocations.entry("hidden", ["acc_t21p3live_stall"]))
        rids.append(rid)
        timeline = []
        while time.monotonic() - t0 < stall_s:
            await asyncio.sleep(10)
            s = ev_ops._revocation(db, ev_ops._now())["revocation_fanout"]
            timeline.append([round(time.monotonic() - t0), s["current_lag_s"], s["open"], s["alarm"]["active"],
                             s["alarm"]["fired"], s["alarm"]["cleared"]])
        ev_ops.set_paused(db, ["revocation_fanout"], False, OP, WHY)
        t1 = time.monotonic()
        while True:
            s = ev_ops._revocation(db, ev_ops._now())["revocation_fanout"]
            row = db[rf.LEDGER].find_one({"_id": rid}, {"applied": 1})
            if row.get("applied") and not s["alarm"]["active"]:
                break
            if time.monotonic() - t1 > 60:
                raise SystemExit("part B: not applied or not cleared in 60 s after resume")
            await asyncio.sleep(1)
        alarm, at = db.events_control.find_one({"_id": rf.ALARM}) or {}, db[rf.LEDGER].find_one({"_id": rid})["at"]
        offsets = {k: round((alarm[k] - at).total_seconds(), 1) for k in ("since", "cleared_at") if alarm.get(k)}
        out["B"] = {"stall_s": stall_s, "alarm_offsets_from_ledger_at_s": offsets, "timeline": timeline, "fired_after_s": next(
            (x[0] for x in timeline if x[3]), None), "after_resume": s, "resume_to_applied_and_cleared_s":
            round(time.monotonic() - t1, 1), "applied_once": db[rf.LEDGER].count_documents({"_id": rid}) == 1}
    finally:
        if db.events_control.find_one({"_id": "revocation_fanout", "paused": True}):
            ev_ops.set_paused(db, ["revocation_fanout"], False, OP, WHY)
        evs = [e["_id"] for e in db.events_outbox.find({"entity_id": {"$in": rids}}, {"_id": 1})]
        out["cleanup"] = {
            "receipts": db.events_receipts.delete_many({"_id": {"$in": [f"revocation_fanout:{e}" for e in evs]}}).deleted_count,
            "outbox": db.events_outbox.delete_many({"_id": {"$in": evs}}).deleted_count,
            "ledger": db[rf.LEDGER].delete_many({"_id": {"$in": rids}}).deleted_count,
            "alarm_row": db.events_control.delete_many({"_id": rf.ALARM}).deleted_count}
        client.close()
        sync.close()
    if "B" in out:
        b = out["B"]
        out["verdict"] = {"p95_under_10s": out["A"]["p95_s"] < 10, "fired_once": b["after_resume"]["alarm"]["fired"] == 1,
                          "cleared_once": b["after_resume"]["alarm"]["cleared"] == 1, "applied_once": b["applied_once"],
                          "since_before_cleared": b["alarm_offsets_from_ledger_at_s"].get("since", 1e9)
                          < b["alarm_offsets_from_ledger_at_s"].get("cleared_at", -1)}
        data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
        data["Q-4_live"] = {**out, "clock": "real (wall time): the preview backend's own worker, a real stall",
                            "must": "p95 under 10 s; the alarm fires once and clears once"}
        MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")
    print(json.dumps(out, default=str))


if __name__ == "__main__":
    asyncio.run(main(float(sys.argv[1]) if len(sys.argv) > 1 else 360.0))
