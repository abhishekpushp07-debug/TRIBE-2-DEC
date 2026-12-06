"""T21 H1 (REQ-186, D-97): read-only trace of the storage residue and measured synthetic-data counts on preview.
IDs only; never prints addresses, paths or the database name. usage: python /app/backend/e1_tests/t21_h1_trace.py"""
import asyncio
import json
import os
import sys
from collections import Counter

sys.path.insert(0, "/app/backend")
os.chdir("/app/backend")
from dotenv import load_dotenv

load_dotenv(".env")
from motor.motor_asyncio import AsyncIOMotorClient

SYNTH = {"$regex": r"@resend\.dev$"}  # every synthetic tester address is a reserved Resend test address


async def main():
    c = AsyncIOMotorClient(os.environ["MONGO_URL"])
    d = c[os.environ["DB_NAME"]]
    cases = [x async for x in d.storage_reconcile.find({"residue_objects": {"$gt": 0}},
                                                     {"kind": 1, "asset_id": 1, "purpose": 1, "state": 1,
                                                      "residue_objects": 1, "residue_bytes": 1, "opened_at": 1})]
    synth_ids = {a["_id"] async for a in d.identity_accounts.find({"email": SYNTH}, {"_id": 1})}
    rows, by = [], Counter()
    for k in cases:
        a = await d.storage_assets.find_one({"_id": k["asset_id"]}, {"owner": 1, "state": 1, "disposed_reason": 1,
                                                                    "pinned.wrapped_key": 1, "created_at": 1})
        owner = (a or {}).get("owner")
        acc = await d.identity_accounts.find_one({"_id": owner}, {"_id": 1}) if owner else None
        cls = "no_asset" if not a else ("owner_deleted" if not acc else ("synthetic_live" if owner in synth_ids else "real_live"))
        key_left = bool(((a or {}).get("pinned") or {}).get("wrapped_key"))
        rows.append({"case": k["_id"], "asset": k["asset_id"], "owner": owner, "owner_class": cls, "kind": k["kind"],
                     "purpose": k.get("purpose"), "case_state": k["state"], "asset_state": (a or {}).get("state"),
                     "reason": (a or {}).get("disposed_reason"), "key_left": key_left,
                     "objects": k["residue_objects"], "bytes": k.get("residue_bytes", 0),
                     "opened_at": str(k.get("opened_at"))[:10]})
        by[(cls, k["kind"], k.get("purpose"), k["state"])] += k["residue_objects"]
    deleted_owners = {r["owner"] for r in rows if r["owner_class"] == "owner_deleted"}
    dl = await d.identity_deletions.count_documents({"account_id": {"$in": sorted(deleted_owners)}}) if deleted_owners else 0
    counts = {
        "identity_accounts_total": await d.identity_accounts.count_documents({}),
        "identity_accounts_synthetic(@resend.dev)": len(synth_ids),
        "profile_records_of_synthetic_accounts": await d.profile_records.count_documents({"_id": {"$in": sorted(synth_ids)}}),
        "profile_records_without_account": len({p["_id"] async for p in d.profile_records.find({}, {"_id": 1})}
                                               - {a["_id"] async for a in d.identity_accounts.find({}, {"_id": 1})}),
        "identity_accounts_tscheck": await d.identity_accounts.count_documents({"email": {"$regex": r"tscheck.*@resend\.dev$"}}),
        "sessions_live_of_synthetic_accounts": await d.identity_sessions.count_documents(
            {"account_id": {"$in": sorted(synth_ids)}, "revoked_at": None}),
        "storage_assets_of_synthetic_accounts": await d.storage_assets.count_documents({"owner": {"$in": sorted(synth_ids)}}),
        "safety_staff": await d.safety_staff.count_documents({}),
        "storage_holds": await d.storage_holds.count_documents({}),
        "events_dlq_open": await d.events_dlq.count_documents({"state": "open"}),
    }
    print(json.dumps({
        "residue_cases": len(rows), "residue_objects": sum(r["objects"] for r in rows),
        "residue_bytes": sum(r["bytes"] for r in rows), "keys_left": sum(r["key_left"] for r in rows),
        "objects_by_owner_class": dict(Counter({r["owner_class"]: 0 for r in rows}) + Counter(
            {cls: n for (cls, *_), n in by.items()})),
        "by_class_kind_purpose_state": {"|".join(map(str, k)): v for k, v in sorted(by.items(), key=str)},
        "deleted_owners": len(deleted_owners), "deleted_owners_with_deletion_record": dl,
        "opened_dates": dict(Counter(r["opened_at"] for r in rows)),
        "synthetic_counts": counts, "rows": rows}, indent=1, default=str))
    c.close()


asyncio.run(main())
