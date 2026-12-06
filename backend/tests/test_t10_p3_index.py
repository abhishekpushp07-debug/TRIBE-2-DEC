"""Tribe 10 P3 · CS-153: online index migration with explain before and after, verify, and cleanup on cancel.

REQ-14..REQ-16 · JRN-7, JRN-8 (small scale). The killOp proof on a large collection is tools/index_load.py.
"""
from datetime import datetime, timedelta, timezone

from motor.motor_asyncio import AsyncIOMotorCollection
from pymongo.errors import OperationFailure

from modules.identity import migrations as im
from modules.platform_schema import ledger, runner
from modules.identity.tests.support import ident  # noqa: F401
from tests.test_t10_p1_schema import _run

IX = next(m for m in im.MIGRATIONS if m.id == "identity.0012_index_sessions_devices_list")


async def _seed(d):
    await d.identity_sessions.drop()
    await d[ledger.COLL].delete_many({})
    await d.identity_sessions.create_index("account_id")  # the app-start index
    t = datetime.now(timezone.utc)
    hot = [{"_id": f"ses_T10P3H{i:05d}", "account_id": "acc_T10P3HOT", "device": "ios", "created_at": t,
            "last_used_at": t - timedelta(minutes=i), "revoked_at": (t if i % 10 < 3 else None)} for i in range(1000)]
    other = [{"_id": f"ses_T10P3O{i:05d}", "account_id": f"acc_T10P3O{i % 200:03d}", "device": "web", "created_at": t,
              "last_used_at": t, "revoked_at": None} for i in range(2000)]
    await d.identity_sessions.insert_many(hot + other)
    await ledger.sync(d, (IX,))


def test_jrn7_index_explain_before_after_and_verify(ident):  # noqa: F811
    async def f(d):
        await _seed(d)
        out = await runner.run_one(d, IX)
        return out, await ledger.get(d, IX.id), await d.identity_sessions.index_information()
    out, rec, info = _run(f)
    n = rec["notes"]
    assert out["state"] == "completed" and "devices_list" in info
    assert n["explain_before"]["plan"][-1] == "IXSCAN(account_id_1)" and n["explain_before"]["examined_per_returned"] > 2
    assert "IXSCAN(devices_list)" in n["explain_after"]["plan"] and n["explain_after"]["examined_per_returned"] <= 2
    assert n["explain_after"]["returned"] == 51 and n["verified"] == {"listed": True, "builds_in_progress": 0,
                                                                     "plan_uses_index": True, "index_serves_query": True}


def test_jrn8_cancelled_build_is_cleaned_up_and_rerun_succeeds(ident, monkeypatch):  # noqa: F811
    real = AsyncIOMotorCollection.create_index

    async def aborted(self, keys, **kw):  # the build gets far enough to list the index, then is killed
        await real(self, keys, **kw)
        raise OperationFailure("Index build aborted: killed by operator", code=276)

    async def f(d):
        await _seed(d)
        monkeypatch.setattr(AsyncIOMotorCollection, "create_index", aborted)
        failed = await runner.run_one(d, IX)
        rec = await ledger.get(d, IX.id)
        info = await d.identity_sessions.index_information()
        monkeypatch.setattr(AsyncIOMotorCollection, "create_index", real)
        again = await runner.run_one(d, IX)  # a failed migration may be rerun
        return failed, rec, info, again, await ledger.get(d, IX.id)
    failed, rec, info, again, rec2 = _run(f)
    assert failed["state"] == "failed" and "devices_list" not in info
    assert rec["notes"]["cleanup"] == {"partial_index_listed": True, "dropped": True, "listed_after_cleanup": False}
    assert rec["notes"]["error_code"] == 276 and rec["notes"]["explain_after_failure"]["plan"][-1] == "IXSCAN(account_id_1)"
    assert again["state"] == "completed" and rec2["attempt"] == 2 and rec2["notes"]["verified"]["plan_uses_index"]
