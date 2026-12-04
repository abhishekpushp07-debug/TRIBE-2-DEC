"""T10-B JRN-11 REQ-21/22 Q-6: the contraction gate on a synthetic deprecated field (scratch DB tscheck_t10c)."""
import asyncio
import os
import subprocess
import tempfile
import threading
from pathlib import Path

from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import MongoClient

import t10  # noqa: F401  (env + path)
from modules.platform_schema import contract as C
from modules.platform_schema import ledger, registry, runner
from modules.platform_schema.spec import Migration
from shared_mongo import client as shared_client  # noqa: E402  T15-R2: no client per call

DB, COLL, FIELD = "tscheck_t10c", "tscheck_contract", "tscheck_legacy_note"
MID = "tscheck.0009_contract_legacy_note"


def mig(retention=30):
    return Migration(id=MID, kind="contract", collection=COLL, description="tscheck contract", removes=(FIELD,),
                     retention_days=retention)


def approvals_repo(tmp: Path) -> Path:
    (tmp / "docs" / "approvals").mkdir(parents=True)
    (tmp / "docs" / "approvals" / f"{MID}.md").write_text(f"Approved: {MID}\n")
    g = ["git", "-C", str(tmp), "-c", "user.name=t", "-c", "user.email=t" + chr(64) + "x.invalid"]
    subprocess.run(g[:3] + ["init", "-q"], check=True)
    subprocess.run(g + ["add", "."], check=True)
    subprocess.run(g + ["commit", "-qm", "a"], check=True)
    return tmp


def test_contract_gate_refusals_then_archive_then_remove():
    sync = shared_client()
    sync.drop_database(DB)
    sd = sync[DB]
    sd[COLL].insert_many([{"_id": f"d{i:03d}", "schema_v": 1, "kept": i, **({FIELD: f"n{i}"} if i < 200 else {})}
                          for i in range(300)])
    tmp = Path(tempfile.mkdtemp(prefix="tscheck_appr_"))
    empty_root = tmp / "code_clean"
    empty_root.mkdir()
    ref_root = tmp / "code_ref"
    ref_root.mkdir()
    (ref_root / "mod.py").write_text(f"x = doc['{FIELD}']\n")
    good = approvals_repo(tmp / "repo")
    no_appr = tmp / "noappr"
    no_appr.mkdir()
    orig_cv = registry.current_version

    async def go():
        c = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=4)
        d = c[DB]
        out = {}
        try:
            await ledger.sync(d, (mig(),))
            out["no_approval"] = await C.contract(d, mig(), 0.5, roots=(empty_root,), approvals_root=no_appr)
            out["no_archive"] = await C.contract(d, mig(0), 0.5, roots=(empty_root,), approvals_root=good)

            stop = threading.Event()

            def reader():
                while not stop.is_set():
                    sd[COLL].find_one({FIELD: "n1"})
            th = threading.Thread(target=reader)
            th.start()
            try:
                out["runtime_read"] = await C.contract(d, mig(), 1.5, roots=(empty_root,), approvals_root=good)
            finally:
                stop.set()
                th.join()
            out["code_ref"] = await C.contract(d, mig(), 0.5, roots=(ref_root,), approvals_root=good)
            await d[COLL].insert_one({"_id": "zz_v0", "kept": -1})  # below schema_v
            registry.current_version = lambda coll: 1 if coll == COLL else orig_cv(coll)
            out["below_target"] = await C.contract(d, mig(), 0.5, roots=(empty_root,), approvals_root=good)
            out["state_blocked"] = (await ledger.get(d, MID))["state"]
            out["intact_while_blocked"] = await d[COLL].count_documents({FIELD: {"$exists": True}})
            await d[COLL].delete_one({"_id": "zz_v0"})
            out["ok"] = await C.contract(d, mig(), 1.0, roots=(empty_root,), approvals_root=good)
            rec = await ledger.get(d, MID)
            out["rec"] = {k: rec["notes"].get(k) for k in ("archived", "removed", "left", "contracted")}
            arch = [a async for a in d[C.ARCHIVE].find({"migration": MID})]
            out["archive"] = (len(arch), all(a.get("retain_until") and a["archived_at"] <= rec["timings"]["completed_at"] for a in arch),
                              sorted(a["values"][FIELD] for a in arch)[:2])
            out["left"] = await d[COLL].count_documents({FIELD: {"$exists": True}})
            out["kept"] = await d[COLL].count_documents({"kept": {"$exists": True}})
            # rollback / older paths
            out["again"] = await C.contract(d, mig(), 0.5, roots=(empty_root,), approvals_root=good)
            out["run_one"] = await runner.run_one(d, mig())
            out["resume"] = await runner.resume(d, mig())
            out["restore_noappr"] = await C.restore(d, mig(), approvals_root=good)
            out["left_after"] = await d[COLL].count_documents({FIELD: {"$exists": True}})
        finally:
            registry.current_version = orig_cv
            c.close()
        return out
    try:
        o = asyncio.run(go())
    finally:
        sync.drop_database(DB)
    print({k: v for k, v in o.items()})
    for k, needle in (("no_approval", "approval"), ("no_archive", "archive"), ("runtime_read", "runtime"),
                      ("code_ref", "code still references"), ("below_target", "below schema_v")):
        assert o[k]["state"] == "blocked" and any(needle in m for m in o[k]["missing"]), (k, o[k])
    assert o["state_blocked"] == "blocked" and o["intact_while_blocked"] == 200
    assert o["ok"]["state"] == "completed" and o["ok"]["archived"] == 200 and o["ok"]["removed"] == 200, o["ok"]
    assert o["archive"][0] == 200 and o["archive"][1] and o["left"] == 0 and o["kept"] == 300
    assert o["again"].get("refused") == "not claimable"
    assert o["run_one"].get("skipped") and o["resume"].get("skipped")
    assert o["restore_noappr"]["restored"] == 0 and o["left_after"] == 0
