"""Tribe 10 P2 · CS-152: batched, checkpointed, pausable backfill. REQ-8..REQ-13 · JRN-5, JRN-6 (small scale).

The 200,000-document load proof (Q-2, Q-3) is docs/evidence/tribe/phase-010/tools/backfill_load.py.
"""
import asyncio
import dataclasses

import pytest

from modules.identity import accounts
from modules.identity import migrations as im
from modules.platform_schema import ledger, runner
from modules.platform_schema.registry import SchemaRegistryError, check
from modules.platform_schema.spec import Migration
from modules.identity.tests.support import ident  # noqa: F401
from tests.test_t10_p1_schema import _run

BF = next(m for m in im.MIGRATIONS if m.kind == "backfill")


def _seed(n: int) -> list[dict]:
    docs = []
    for i in range(n):
        d = {"_id": f"acc_T10P2{i:06d}", "primary_identity": f"email_otp:p2-{i}@example.com", "age_state": "AGE_DECLARED",
             "policy_epoch": i % 3}
        if i % 7 == 0:
            d.update(security_state="LOCKED", security_version=3, lock_reason="compromised")
        if i % 5 == 0:
            d["identities_version"] = 2
        if i % 11 == 0:
            d.update(security_state="ACTIVE", security_version=1, identities_version=4, schema_v=1)  # already v1
        docs.append(d)
    return docs


async def _fresh(d, n=1234):
    await d.identity_accounts.delete_many({})
    await d[ledger.COLL].delete_many({})
    await d.identity_accounts.insert_many(_seed(n))
    await ledger.sync(d, (BF,))


def test_backfill_lifts_every_v0_and_keeps_values(ident):  # noqa: F811
    m = dataclasses.replace(BF, window=100)

    async def f(d):
        await _fresh(d)
        out = await runner.run_one(d, m)
        return out, await ledger.get(d, m.id), [x async for x in d.identity_accounts.find({})]
    out, rec, docs = _run(f)
    seed = {x["_id"]: x for x in _seed(1234)}
    v0 = sum(1 for x in seed.values() if "schema_v" not in x)
    assert out["state"] == "completed" and rec["counts"] == {"offered": 1234, "accepted": v0, "completed": v0,
                                                             "rejected": 1234 - v0}
    for x in docs:
        want = {**seed[x["_id"]], **{k: v for k, v in im.ACCOUNT_V1_DEFAULTS.items() if seed[x["_id"]].get(k) is None},
                "schema_v": 1}
        assert x == want
    assert rec["notes"]["health"]["replication_lag"] == "n/a (standalone)"


def test_pause_live_writes_resume_live_writes_win(ident):  # noqa: F811
    m = dataclasses.replace(BF, window=100)

    async def f(d):
        await _fresh(d)
        attempt = await ledger.claim(d, m.id)
        await d[ledger.COLL].update_one({"_id": m.id}, {"$set": {"pause_requested": True}})
        first = await runner._backfill(d, m, attempt)
        cp = (await ledger.get(d, m.id))["checkpoint"]
        # live writes: two documents not yet processed (one old writer, one new-shape writer) and one processed
        await d.identity_accounts.update_one({"_id": "acc_T10P2000901"}, {"$set": {"security_state": "LOCKED"}, "$inc": {"security_version": 5}})
        await d.identity_accounts.update_one({"_id": "acc_T10P2000902"}, {"$set": {"schema_v": 1, "identities_version": 7,
                                                                                  "security_state": "ACTIVE", "security_version": 0}})
        await d.identity_accounts.update_one({"_id": "acc_T10P2000003"}, {"$inc": {"identities_version": 1}})
        out = await runner.resume(d, m)
        rec = await ledger.get(d, m.id)
        docs = {x["_id"]: x async for x in d.identity_accounts.find({"_id": {"$in": ["acc_T10P2000901", "acc_T10P2000902", "acc_T10P2000003"]}})}
        left = await d.identity_accounts.count_documents(runner.pending(m))
        return first, cp, out, rec, docs, left
    first, cp, out, rec, docs, left = _run(f)
    assert first["state"] == "paused" and first["by"] == "operator" and cp == "acc_T10P2000099"
    assert out["state"] == "completed" and rec["attempt"] == 2 and left == 0
    assert rec["counts"]["offered"] == 1234  # every document offered exactly once across both attempts
    assert docs["acc_T10P2000901"]["security_state"] == "LOCKED" and docs["acc_T10P2000901"]["security_version"] == 5
    assert docs["acc_T10P2000902"]["identities_version"] == 7  # the new-shape write was not touched
    assert docs["acc_T10P2000003"]["identities_version"] == 1 and docs["acc_T10P2000003"]["schema_v"] == 1


def test_stale_attempt_cannot_move_the_checkpoint(ident):  # noqa: F811
    m = dataclasses.replace(BF, window=100)

    async def f(d):
        await _fresh(d, 300)
        a1 = await ledger.claim(d, m.id)  # this worker "dies" before its first window
        done = await runner.resume(d, m)  # the operator resumes: attempt 2 owns the run now
        late = await runner._backfill(d, m, a1)  # the dead worker wakes up
        return a1, done, late, await ledger.get(d, m.id)
    a1, done, late, rec = _run(f)
    assert a1 == 1 and done["state"] == "completed" and late["state"] == "stale"
    assert rec["state"] == "completed" and rec["attempt"] == 2 and rec["counts"]["offered"] == 300


def test_jrn6_latency_budget_pauses_by_itself(ident):  # noqa: F811
    m = dataclasses.replace(BF, window=100)

    async def f(d):
        await _fresh(d, 500)
        tripped = await runner.run_one(d, m, budget_ms=0.0)
        rec = await ledger.get(d, m.id)
        not_rerun = [await runner.run_one(d, m)]  # run and the startup runner never resume a paused backfill
        done = await runner.resume(d, m)
        return tripped, rec, not_rerun, done
    tripped, rec, not_rerun, done = _run(f)
    assert tripped["state"] == "paused" and tripped["by"] == "probe_latency_ms"
    assert rec["notes"]["paused_by"]["signal"] == "probe_latency_ms" and rec["notes"]["paused_by"]["budget"] == 0.0
    assert not_rerun[0].get("skipped") == "not claimable" and done["state"] == "completed"


def test_req13_new_accounts_are_written_v1(ident):  # noqa: F811
    async def f(d):
        acc, created = await accounts.resolve_or_create(d, "email_otp", "p2-new@example.com", "p2-new@example.com", True)
        return created, await d.identity_accounts.find_one({"_id": acc.id})
    created, doc = _run(f)
    assert created and doc["schema_v"] == 1 and doc["security_state"] == "ACTIVE"
    assert doc["security_version"] == 0 and doc["identities_version"] == 0


def test_read_adapter_lifts_v0_in_memory():
    v0 = {"_id": "acc_x", "age_state": "AGE_DECLARED", "security_state": "LOCKED"}
    out = im.read("identity_accounts", v0)
    assert out["schema_v"] == 1 and out["security_state"] == "LOCKED" and out["security_version"] == 0
    assert out["identities_version"] == 0 and "schema_v" not in v0


def test_registry_backfill_needs_compute_and_rising_version():
    bad = Migration(id="identity.0012_bad", kind="backfill", collection="identity_accounts", description="x", v_from=0, v_to=1)
    with pytest.raises(SchemaRegistryError, match="computes stages"):
        check("identity", (bad,), im.FIELDS, im.CURRENT)
