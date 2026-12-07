"""Tribe 15 P6 · CS-222: contract version deprecation (REQ-52..REQ-55; JRN-45..JRN-47; Q-7, Q-8)."""
import dataclasses
import json
import os
import statistics
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
REPO = BACKEND.parent

from modules.identity import security  # noqa: E402
from modules.identity.tests.support import ident  # noqa: E402,F401
from modules.platform_contracts import adapters, exports, gate, projection, registry, versions  # noqa: E402
from modules.platform_contracts.registry import REGISTRY  # noqa: E402
from modules.platform_events import consumer, relay, restrictions, security_state  # noqa: E402
from modules.platform_evidence.history import HISTORY_BASE
from tests.test_t13_p2_consumer import Fake, arun, make, move_and_consume  # noqa: E402
from tests.test_t14_p1_replay import inspect, plan  # noqa: E402
from tests.test_t15_p3_adapters import FIXTURES, old_rows  # noqa: E402

T = "identity.account_locked"
NOW = lambda: datetime.now(timezone.utc)  # noqa: E731


def ops(*args, db):
    return subprocess.run([sys.executable, "-m", "modules.platform_events.ops", *args, "--db", db], cwd=BACKEND,
                          capture_output=True, text=True, timeout=120)


@pytest.fixture(autouse=True)
def _fresh_cache():
    versions._seen.clear()
    yield
    versions._seen.clear()


# ---- JRN-45, REQ-52: deprecate with a window of at least 14 days; the adapter stays; audited; refusals


def test_jrn45_deprecate_records_a_window_keeps_the_adapter_and_is_audited(ident):
    db, _, _ = ident
    r = ops("contract", "deprecate", "--type", T, "--version", "0", "--operator", "tests", "--reason", "jrn45",
            db=db.name)
    out = json.loads(r.stdout)["deprecate"]
    assert r.returncode == 0 and out["state"] == "deprecated" and out["window_days"] == 14 and out["adapter_kept"]
    ends = datetime.fromisoformat(out["window_ends"])
    assert abs((ends - NOW()).total_seconds() - 14 * 86400) < 120
    assert (T, 0) in adapters.ADAPTERS  # the adapter stays
    doc = db[versions.VERSIONS].find_one({"_id": f"{T}@v0"})
    assert [a["action"] for a in doc["audit"]] == ["deprecate"] and doc["audit"][0]["by"] == "tests"
    longer = json.loads(ops("contract", "deprecate", "--type", T, "--version", "0", "--window-days", "30",
                            "--operator", "tests", "--reason", "longer", db=db.name).stdout)["deprecate"]
    assert datetime.fromisoformat(longer["window_ends"]) > ends  # only ever extended
    for bad in (["--window-days", "13"], ["--operator", "a@b.c"], ["--reason", "x@y.z"]):
        args = {"--window-days": "14", "--operator": "tests", "--reason": "r"}
        args.update(dict(zip(bad[::2], bad[1::2])))
        r = ops("contract", "deprecate", "--type", T, "--version", "0", *sum(args.items(), ()), db=db.name)
        assert r.returncode != 0, bad
    assert ops("contract", "deprecate", "--type", T, "--version", "1", "--operator", "t", "--reason", "r",
               db=db.name).returncode != 0  # the current version
    assert ops("contract", "deprecate", "--type", "nope.nope", "--version", "0", "--operator", "t", "--reason", "r",
               db=db.name).returncode != 0
    assert "@" not in json.dumps(db[versions.VERSIONS].find_one({"_id": f"{T}@v0"})["audit"], default=str)


# ---- REQ-53: the adoption report (consumers, replay, export); at most one write per actor, version and minute


def test_req53_adoption_report_names_each_actor_and_version(ident, monkeypatch, tmp_path):
    db, _, _ = ident
    Fake(monkeypatch)
    monkeypatch.setattr(relay, "OPTIONAL_ON", {"security_state"})
    a, b = make(db, 2)
    old_rows(db, [a])  # an old (v0) event in the todo
    arun(lambda d: security.lock(d, b, "compromised", "tests"))
    arun(move_and_consume)
    arun(lambda d: security_state.consume_once(d, "p6"))
    monkeypatch.setenv("OPS_EXPORT_DIR", str(tmp_path))
    exports.run(db, "receipt_outcomes", "tests", "adoption check")
    r = json.loads(ops("contract", "adoption", "--type", T, db=db.name).stdout)["adoption"]
    got = {(x["actor"], x["version"]) for x in r["adoption"]}
    assert {("consumer:security_notice", 0), ("consumer:security_notice", 1), ("consumer:security_state", 1),
            ("relay", 1), ("export:receipt_outcomes", 1)} <= got, got
    assert all(x["last_used_at"] >= x["first_used_at"] for x in r["adoption"])


@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_q8_adoption_adds_no_measurable_cost_and_writes_once_per_minute(ident, monkeypatch):
    db, _, _ = ident
    writes = {"n": 0}
    real = versions._doc

    def counting(*a):
        writes["n"] += 1
        return real(*a)
    monkeypatch.setattr(versions, "_doc", counting)
    events = [c["input"] for c in FIXTURES] * 10  # 1,000 v0 events

    def run(with_note):
        async def go(d):
            out = []
            for ev in events:
                t0 = time.perf_counter()
                cur, _, _ = adapters.as_current(ev)
                registry.validate(cur)
                if with_note:
                    await versions.note(d, "consumer:security_notice", ev.get("type"), adapters.version_of(ev))
                out.append((time.perf_counter() - t0) * 1000)
            return sorted(out)
        return arun(go)
    base, noted = run(False), run(True)
    p95 = lambda xs: xs[int(0.95 * (len(xs) - 1))]  # noqa: E731
    print("Q-8", {"events": len(events), "adapt_validate_p95_ms": round(p95(base), 4),
                  "with_adoption_p95_ms": round(p95(noted), 4), "adoption_writes": writes["n"],
                  "median_ms": round(statistics.median(noted), 4)})
    assert writes["n"] <= 4 * 2  # 4 types, at most once per minute each (a minute boundary may add one)
    assert p95(noted) < 2 and p95(noted) - p95(base) < 0.05  # hot path: a dict lookup


# ---- REQ-54: retire refused before the window ends and while in use, naming the users; Q-7


def test_req54_retire_refused_in_window_and_in_use_naming_users_then_retires_keeping_the_adapter(ident):
    db, _, _ = ident
    dep = versions.deprecate(db, T, 0, "tests", "req54")
    assert versions.retire(db, T, 0, "tests", "too soon")["refused"] == "window_open"
    after = versions._utc(dep["window_ends"]) + timedelta(seconds=1)
    versions.note_sync(db, "job:nightly_rollup", T, 0)
    got = versions.retire(db, T, 0, "tests", "in use", now=after)
    assert got == {"refused": "in_use", "users": ["job:nightly_rollup"]}
    db[versions.ADOPTION].delete_many({})
    [a] = make(db, 1)
    old_rows(db, [a])  # an open v0 row: some consumer will still run it
    assert versions.retire(db, T, 0, "tests", "open", now=after)["users"] == ["outbox:open_rows"]
    db.events_outbox.delete_many({})
    done = versions.retire(db, T, 0, "tests", "clean", now=after)
    assert done["retired"]["state"] == "retired" and done["retired"]["mode"] == "adapter"
    assert done["retirements_json_entry"]["version"] == 0 and (T, 0) in adapters.ADAPTERS
    assert versions.retire(db, T, 0, "tests", "again", now=after) == {"refused": "retired"}
    audit = [x["action"] for x in db[versions.VERSIONS].find_one({"_id": f"{T}@v0"})["audit"]]
    assert audit == ["deprecate", "retire_refused", "retire_refused", "retire_refused", "retire"]


def test_q7_zero_retirements_while_a_version_was_in_use(ident):
    db, _, _ = ident
    attempts, retired_in_use, retired = 0, 0, 0
    for i in range(40):
        t = list(REGISTRY)[i % 4]
        db[versions.VERSIONS].delete_many({})
        db[versions.ADOPTION].delete_many({})
        dep = versions.deprecate(db, t, 0, "tests", "q7", now=NOW() - timedelta(days=20 if i % 4 else 5))
        if i % 2 == 0:
            versions.note_sync(db, f"job:q7_{i}", t, 0)
        versions._seen.clear()
        in_use = bool(versions.users(db, t, 0, versions._utc(dep["deprecated_at"])))
        r = versions.retire(db, t, 0, "tests", "q7")
        attempts += 1
        if "retired" in r:
            retired += 1
            retired_in_use += in_use
        else:
            assert r["refused"] in ("in_use", "window_open")
    print("Q-7", {"attempts": attempts, "retired": retired, "retired_while_in_use": retired_in_use})
    assert retired_in_use == 0 and retired == 20  # unused (odd i) and the window closed (i % 4 != 0): all 20 odd i


# ---- JRN-46 (race): a scheduled older job surfaces after every online caller switched; retire names it


def test_jrn46_a_late_scheduled_replay_of_v0_inside_the_window_blocks_retirement(ident, monkeypatch):
    db, _, _ = ident
    Fake(monkeypatch)
    accs = make(db, 5)
    old_rows(db, accs, todo=False)  # v0 rows only a replay reaches
    dep = versions.deprecate(db, T, 0, "tests", "jrn46", now=NOW() - timedelta(days=15))
    db[versions.ADOPTION].insert_one({"_id": "consumer:security_notice|t|v0", "actor": "consumer:security_notice",
                                      "kind": "consumer", "type": T, "version": 0,
                                      "first_used_at": NOW() - timedelta(days=40),
                                      "last_used_at": NOW() - timedelta(days=16)})  # switched before the window
    run = plan()
    inspect(run["_id"])
    r = ops("replay", "--apply", run["_id"], "--operator", "tests", "--reason", "operator_test", db=db.name)
    assert r.returncode == 0, r.stderr[-300:]
    got = versions.retire(db, T, 0, "tests", "after the job")
    assert got == {"refused": "in_use", "users": [f"replay:{run['_id']}"]}, got
    assert versions._utc(dep["window_ends"]) < NOW()  # the window had ended: only the late job blocks it


# ---- retiring without an adapter holds old events as schema_refused with a diagnosis; never dropped


def test_retired_without_adapter_holds_old_events_with_a_diagnosis(ident, monkeypatch, tmp_path):
    db, _, _ = ident
    Fake(monkeypatch)
    path = tmp_path / "retirements.json"
    path.write_text(json.dumps({"entries": [{"type": T, "version": 0, "mode": "held", "retirement_id": "ret_x"}]}))
    monkeypatch.setattr(versions, "RETIREMENTS", path)
    monkeypatch.delitem(adapters.ADAPTERS, (T, 0))
    [a] = make(db, 1)
    [eid] = old_rows(db, [a])
    arun(move_and_consume)
    rec = db.events_receipts.find_one({"event_id": eid, "consumer": "security_notice"})
    assert (rec["reason"], rec["diagnosis"]) == ("schema_refused", f"retired:{T}:v0")
    assert db.events_dlq.find_one({"event_id": eid})["diagnosis"] == f"retired:{T}:v0"
    assert db.events_outbox.find_one({"_id": eid}) is not None  # kept, never dropped


# ---- CI: a version cannot leave the registry without a recorded retirement


def test_gate_removed_without_retirement(monkeypatch, tmp_path):
    reg = {t: dataclasses.replace(c, old_versions=()) if t == T else c for t, c in REGISTRY.items()}
    codes = [(f["code"], f["event_type"]) for f in gate.findings(registry=reg)]
    assert ("removed_without_retirement", T) in codes
    path = tmp_path / "retirements.json"
    path.write_text(json.dumps({"entries": [{"type": T, "version": 0, "mode": "adapter", "retirement_id": "r"}]}))
    monkeypatch.setattr(versions, "RETIREMENTS", path)
    assert ("removed_without_retirement", T) not in [(f["code"], f["event_type"]) for f in gate.findings(registry=reg)]
    assert gate.findings() == []


# ---- JRN-47 (rollback): an older build's code against the data after a retirement reopens nothing


OLD_BUILD = HISTORY_BASE  # D-105: T15 P4 (ea8df37) is history only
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


def test_jrn47_rollback_after_retirement_reopens_no_restricted_item_and_widens_no_row(ident, monkeypatch, tmp_path):
    db, _, _ = ident
    Fake(monkeypatch)
    monkeypatch.setattr(relay, "OPTIONAL_ON", {"security_state"})
    a, b = make(db, 2)
    old_rows(db, [a])
    for x in (a, b):
        arun(lambda d, x=x: security.lock(d, x, "compromised", "tests"))

    async def relay_and_project(d):
        f = await relay.acquire(d, "p6", 5)
        await relay.relay_once(d, f, limit=1000)
        await relay.release(d, "p6", f)
        await security_state.consume_once(d, "p6")
    arun(relay_and_project)
    restrictions.restrict(db, a, "privacy_request", "tests")
    db.events_outbox.update_many({"todo": "security_state"}, {"$pull": {"todo": "security_state"}})
    db.events_outbox.update_many({"todo": []}, {"$unset": {"todo": ""}})
    dep = versions.deprecate(db, T, 0, "tests", "jrn47", now=NOW() - timedelta(days=15))
    db[versions.ADOPTION].delete_many({})
    assert "retired" in versions.retire(db, T, 0, "tests", "jrn47"), versions.users(db, T, 0, dep["deprecated_at"])
    proj_before = sorted(db[projection.SECURITY_STATE].find({}), key=lambda r: r["_id"])
    a_receipts = sorted(db.events_receipts.find({"entity_id": a, "consumer": "security_notice"}), key=lambda r: r["_id"])
    assert a_receipts and all(r["reason"] == "restricted" for r in a_receipts)
    old = tmp_path / "old"
    old.mkdir()
    tar = subprocess.run(f"git -C {REPO} archive {OLD_BUILD} backend/modules | tar -x -C {old}", shell=True,
                         capture_output=True, text=True)
    assert tar.returncode == 0, tar.stderr
    env = {**os.environ, "DB_NAME": db.name, "IDENTITY_DB_NAME": db.name}
    r = subprocess.run([sys.executable, "-c", OLD_RUN], cwd=old / "backend", env=env, capture_output=True,
                       text=True, timeout=120)
    assert r.returncode == 0, r.stderr[-500:]
    sent = json.loads(r.stdout.strip().splitlines()[-1])["sent"]
    proj_after = sorted(db[projection.SECURITY_STATE].find({}), key=lambda r: r["_id"])
    a_after = sorted(db.events_receipts.find({"entity_id": a, "consumer": "security_notice"}), key=lambda r: r["_id"])
    rb = db.events_receipts.find_one({"entity_id": b, "consumer": "security_notice"})
    print("JRN-47", {"old_build": OLD_BUILD, "sent": sent, "restricted_reopened": int(a_after != a_receipts),
                     "projection_rows_widened": sum(1 for x, y in zip(proj_before, proj_after)
                                                    if x.get("restricted") and not y.get("restricted"))})
    assert a_after == a_receipts and proj_after == proj_before  # nothing reopened, nothing widened
    assert sent == 1 and rb["status"] == "applied"  # the old build still serves the unrestricted account
    assert db[projection.SECURITY_STATE].find_one({"_id": a})["restricted"] is True
