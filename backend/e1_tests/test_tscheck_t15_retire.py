"""JRN-46 + JRN-47: retire refused while the window is open and while a late replay job used v0 (named);
clean retire keeps the adapter, or holds old events; removed_without_retirement gate; rollback to ea8df37."""
import dataclasses
import json
import os
import subprocess
import tempfile
from datetime import timedelta
from pathlib import Path

import t15c

from modules.platform_evidence.history import HISTORY_BASE

T = t15c.T


def _retire(dbn):
    return t15c.ops_json(dbn, "contract", "retire", "--type", T, "--version", "0", "--operator", "tscheck-sdet",
                         "--reason", "tscheck")


def test_retire_window_open_then_late_replay_named_then_clean_retire(monkeypatch):
    from modules.platform_contracts import adapters, versions
    t15c.Fake(monkeypatch)
    dbn, dbn2 = t15c.harness_name(), t15c.harness_name()
    try:
        d = t15c.mdb(dbn)
        versions.deprecate(d, T, 0, "tscheck-sdet", "tscheck")
        rc, out, err = _retire(dbn)
        assert rc == 0 and out["retire"]["refused"] == "window_open", (out, err)
        d[versions.VERSIONS].delete_one({"_id": f"{T}@v0"})  # our own throwaway db
        versions.deprecate(d, T, 0, "tscheck-sdet", "tscheck", now=t15c.now() - timedelta(days=15))
        accs = t15c.make(d, 3)
        t15c.old_rows(d, accs, todo=False)
        run = t15c.plan(dbn)
        t15c.inspect(dbn, run["_id"])
        p = t15c.cli(dbn, "replay", "--apply", run["_id"], "--operator", "tscheck-sdet", "--reason", "operator_test",
                     "--fake-provider", tempfile.mktemp(prefix="tscheck-t15c-"))
        assert p.returncode == 0, p.stderr[-300:]
        rc, out, err = _retire(dbn)
        assert out["retire"] == {"refused": "in_use", "users": [f"replay:{run['_id']}"]}, (out, err)
        # no use at all: retires, adapter kept
        d2 = t15c.mdb(dbn2)
        versions.deprecate(d2, T, 0, "tscheck-sdet", "tscheck", now=t15c.now() - timedelta(days=15))
        rc, out, err = _retire(dbn2)
        ret = out["retire"]
        assert rc == 0 and ret["retired"]["state"] == "retired" and ret["retired"]["mode"] == "adapter", (out, err)
        assert ret["retirements_json_entry"]["version"] == 0 and (T, 0) in adapters.ADAPTERS
        audit = [a["action"] for a in d2[versions.VERSIONS].find_one({"_id": f"{T}@v0"})["audit"]]
        assert audit == ["deprecate", "retire"]
    finally:
        t15c.drop(dbn)
        t15c.drop(dbn2)


def test_retired_held_without_adapter_never_dropped(monkeypatch, tmp_path):
    from modules.platform_contracts import adapters, versions
    t15c.Fake(monkeypatch)
    path = tmp_path / "retirements.json"
    path.write_text(json.dumps({"entries": [{"type": T, "version": 0, "mode": "held", "retirement_id": "ret_tscheck"}]}))
    monkeypatch.setattr(versions, "RETIREMENTS", path)
    monkeypatch.delitem(adapters.ADAPTERS, (T, 0))
    dbn = t15c.harness_name()
    try:
        d = t15c.mdb(dbn)
        accs = t15c.make(d, 2)
        ids = t15c.old_rows(d, accs)
        t15c.run_harness(dbn, t15c.t15b.move_and_consume)
        for eid in ids:
            rec = d.events_receipts.find_one({"event_id": eid, "consumer": "security_notice"})
            assert (rec["reason"], rec["diagnosis"]) == ("schema_refused", f"retired:{T}:v0"), rec
            assert d.events_outbox.find_one({"_id": eid}) is not None
            assert d.events_dlq.find_one({"event_id": eid})["diagnosis"] == f"retired:{T}:v0"
    finally:
        t15c.drop(dbn)


def test_gate_removed_without_retirement(monkeypatch, tmp_path):
    from modules.platform_contracts import gate, versions
    from modules.platform_contracts.registry import REGISTRY
    reg = {t: dataclasses.replace(c, old_versions=()) if t == T else c for t, c in REGISTRY.items()}
    assert ("removed_without_retirement", T) in [(f["code"], f["event_type"]) for f in gate.findings(registry=reg)]
    path = tmp_path / "r.json"
    path.write_text(json.dumps({"entries": [{"type": T, "version": 0, "mode": "adapter", "retirement_id": "r"}]}))
    monkeypatch.setattr(versions, "RETIREMENTS", path)
    assert ("removed_without_retirement", T) not in [(f["code"], f["event_type"]) for f in gate.findings(registry=reg)]


OLD_RUN = """
import asyncio, json, os, sys
sys.path.insert(0, '.')
from motor.motor_asyncio import AsyncIOMotorClient
from modules.platform_events import consumer, relay
sent = []
async def fake(to, s, h): sent.append(1)
consumer.PROVIDER['send'] = fake
consumer.environment = lambda: 'staging'
async def main():
    c = AsyncIOMotorClient(os.environ['MONGO_URL'], tz_aware=True)
    d = c[os.environ['DB_NAME']]
    for _ in range(2):
        f = await relay.acquire(d, 'old-build', 5)
        await relay.relay_once(d, f, limit=1000)
        await relay.release(d, 'old-build', f)
        await consumer.consume_once(d, 'old-build', limit=1000)
    print(json.dumps({'sent': len(sent)}))
asyncio.run(main())
"""


def test_rollback_to_ea8df37_reopens_nothing_widens_nothing(monkeypatch, tmp_path):
    from modules.platform_contracts import projection, versions
    from modules.platform_events import restrictions
    t15c.Fake(monkeypatch)
    t15c.project_on(monkeypatch)
    versions._seen.clear()
    dbn = t15c.harness_name()
    try:
        d = t15c.mdb(dbn)
        a, b = t15c.make(d, 2)
        t15c.old_rows(d, [a])  # a v0 notice still waiting when the restriction lands
        for x in (a, b):
            t15c.lock(dbn, x)

        async def relay_and_project_only(dd):
            from modules.platform_events import relay, security_state
            f = await relay.acquire(dd, "tscheck-t15c", 5)
            await relay.relay_once(dd, f, limit=1000)
            await relay.release(dd, "tscheck-t15c", f)
            await security_state.consume_once(dd, "tscheck-t15c", limit=1000)
        t15c.run_harness(dbn, relay_and_project_only)
        restrictions.restrict(d, a, "privacy_request", "tscheck-sdet")
        t15c.unlock(dbn, b)  # a fresh unrestricted event the old build will serve
        d.events_outbox.update_many({"todo": "security_state"}, {"$pull": {"todo": "security_state"}})
        d.events_outbox.update_many({"todo": []}, {"$unset": {"todo": ""}})
        versions.deprecate(d, T, 0, "tscheck-sdet", "tscheck", now=t15c.now() - timedelta(days=15))
        d[versions.ADOPTION].delete_many({})  # throwaway db only
        rc, out, err = _retire(dbn)
        assert "retired" in out.get("retire", {}), (out, err)
        proj_before = t15c.rows(dbn)
        rec_a = sorted(d.events_receipts.find({"entity_id": a, "consumer": "security_notice"}), key=lambda r: r["_id"])
        assert rec_a and all(r["reason"] == "restricted" for r in rec_a), rec_a
        old = tmp_path / "old"
        old.mkdir()
        tar = subprocess.run(f"git -C /app archive {HISTORY_BASE} backend/modules | tar -x -C {old}", shell=True,
                             capture_output=True, text=True)
        assert tar.returncode == 0, tar.stderr
        env = {**os.environ, "DB_NAME": dbn, "IDENTITY_DB_NAME": dbn}
        r = subprocess.run([t15c.PY, "-c", OLD_RUN], cwd=str(Path(old) / "backend"), env=env, capture_output=True,
                           text=True, timeout=120)
        assert r.returncode == 0, r.stderr[-500:]
        rec_a2 = sorted(d.events_receipts.find({"entity_id": a, "consumer": "security_notice"}), key=lambda r: r["_id"])
        proj_after = t15c.rows(dbn)
        widened = sum(1 for k, v in proj_before.items() if v.get("restricted") and not proj_after[k].get("restricted"))
        assert rec_a2 == rec_a, "restricted receipts reopened"
        assert widened == 0 and proj_after == proj_before
    finally:
        t15c.drop(dbn)
