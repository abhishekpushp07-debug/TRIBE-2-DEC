"""Tribe 20 P3a-2 · CS-138: the deadline watcher (REQ-178, REQ-181; JRN-124; Q-6; D-92, D-93) and the D-93 carried
legal `remove_avatar` crash rounds. Synthetic cases only; short clocks through the `short_clock` fixture only."""
import asyncio
import json
import os
import random
import re
import signal
import subprocess
import sys
import time
from datetime import timedelta
from pathlib import Path

import pytest

from modules.identity import routes as identity_routes
from modules.platform_api import budgets
from modules.platform_events import leases
from modules.platform_storage import uploads
from modules.profile import store as profiles
from modules.safety import actions, cases, deadlines, policy, staff
from tests.test_t19_p3a1_staff import (  # noqa: F401
    av,
    bl,
    bulk,
    de,
    ident,
    member,
    prof,
    rd,
    st,
    stor,
)
from tests.test_t19_p3a2_actions import prev_of, world
from tests.test_t20_p2a21_appeals import run
from tests.test_t20_p3a1_legal import intake, legal_lead

MEASURE = Path("/app/docs/evidence/tribe/phase-020/P3a-2/measure.json")
BACKEND = Path(__file__).resolve().parents[1]
ALARM = re.compile(r"^WARNING safety deadline: case (case_[0-9A-Za-z]+) lane (L|S0) passed (p50|p80)$")
PRODUCTION_LEGAL_CLOCK = timedelta(hours=3)


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


@pytest.fixture
def short_clock(monkeypatch):
    """Test only: set the legal clock to `seconds` for intakes in this test; production stays 3 h."""
    def set_(seconds: float):
        monkeypatch.setattr(policy, "LEGAL_CLOCK", timedelta(seconds=seconds))
    yield set_
    monkeypatch.undo()
    assert policy.LEGAL_CLOCK == PRODUCTION_LEGAL_CLOCK


def test_production_clocks_are_untouched_by_the_short_clock_fixture():
    assert policy.LEGAL_CLOCK == PRODUCTION_LEGAL_CLOCK and deadlines.EVERY_S == 15.0 and deadlines.TTL_S == 30.0
    assert "short_clock" not in Path(policy.__file__).read_text() + Path(deadlines.__file__).read_text()


def _watcher(db_name, holder, env=None, once=False):
    return subprocess.Popen([sys.executable, "-m", "modules.safety.deadlines", "--db", db_name, "--holder", holder,
                             *(["--once"] if once else [])], cwd=BACKEND, stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, text=True, env={**os.environ, **(env or {})})


# ---------------------------------------------------------------- Q-6 · JRN-124
def test_q6_jrn124_20_legal_cases_short_clocks_active_watcher_sigkilled_standby_fires_all_once(st, short_clock):  # noqa: F811
    db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        _, lid, _, _ = await member(c, sink, "t20w1l@example.com", "Legal")
        _, bid, bh, _ = await member(c, sink, "t20w1b@example.com", "Bilal")
        world(lid, bid)
        await legal_lead(d, lid)
        ids = []
        for i in range(20):
            short_clock(50 + 2 * i)  # p50 at 25-44 s, p80 at 40-70 s after intake
            ids.append((await intake(d, lid, bh, received_at=cases.clock().isoformat()))["case_id"])
        assert policy.LEGAL_CLOCK != PRODUCTION_LEGAL_CLOCK
        a = _watcher(db.name, "watcher-a")
        await asyncio.sleep(1.5)
        b = _watcher(db.name, "watcher-b")
        kill_after = random.uniform(5, 20)  # before any p50: the standby must fire every escalation
        await asyncio.sleep(kill_after)
        slot = await d[leases.LEASES].find_one({"kind": deadlines.KIND}, {"holder": 1})
        active, standby = (a, b) if slot["holder"] == "watcher-a" else (b, a)
        active.send_signal(signal.SIGKILL)
        killed_at = time.monotonic()
        deadline = time.monotonic() + 150
        while time.monotonic() < deadline:
            done = await d[cases.CASES].count_documents({"_id": {"$in": ids}, "escalations.p80": {"$ne": None}})
            if done == 20:
                break
            await asyncio.sleep(2)
        await asyncio.sleep(1)
        standby.send_signal(signal.SIGKILL)
        out_active, out_standby = active.communicate()[0], standby.communicate()[0]
        late, missing = [], 0
        for cdoc in await d[cases.CASES].find({"_id": {"$in": ids}}).to_list(None):
            th = deadlines.thresholds(cdoc)
            for m in ("p50", "p80"):
                at = (cdoc.get("escalations") or {}).get(m)
                if at is None:
                    missing += 1
                    continue
                lag = (cases._utc(at) - th[m]).total_seconds()
                if not 0 <= lag <= 60:
                    late.append(round(lag, 1))
        lines = [ln for ln in (out_active + out_standby).splitlines() if "safety deadline" in ln]
        keys = [ALARM.match(ln).groups()[0::2] if ALARM.match(ln) else ("bad", ln) for ln in lines]
        return {"cases": 20, "escalations_expected": 40, "fired": 40 - missing, "late_over_60s": late,
                "max_lag_s": max([0.0] + [
                    (cases._utc(x["escalations"][m]) - deadlines.thresholds(x)[m]).total_seconds()
                    for x in await d[cases.CASES].find({"_id": {"$in": ids}}).to_list(None) for m in ("p50", "p80")
                    if (x.get("escalations") or {}).get(m)]),
                "kill_after_s": round(kill_after, 1), "killed_rc": active.returncode, "alarm_lines": len(lines),
                "duplicates": len(keys) - len(set(keys)), "unscrubbed": sum(1 for k in keys if k[0] == "bad"),
                "fired_by_killed": sum(1 for ln in out_active.splitlines() if "safety deadline" in ln),
                "all_fired_after_kill_s": round(time.monotonic() - killed_at, 1)}

    out = run(go)
    _measure("q6_jrn124", out)
    assert out["fired"] == 40 and out["late_over_60s"] == [] and out["duplicates"] == 0 and out["unscrubbed"] == 0
    assert out["alarm_lines"] == 40 and out["killed_rc"] == -signal.SIGKILL


# ---------------------------------------------------------------- idle, pause and the queues flag
def test_idle_is_no_lease_no_write_and_the_queue_flag_counts_escalations(st):  # noqa: F811
    async def go(c):
        d = identity_routes.db()
        before = await d[leases.LEASES].count_documents({"kind": deadlines.KIND})
        r = await deadlines.watch_once(d, "idle-watcher")
        idle = {"result": r, "lease_docs_written": await d[leases.LEASES].count_documents({"kind": deadlines.KIND}) - before}
        now = cases.clock()
        await d[cases.CASES].insert_one({"_id": "case_wq1", "kind": "report", "schema_v": 1, "subject": "acc_x",
                                         "open": True, "state": "open", "severity": "S0", "rev": 1, "links": {},
                                         "created_at": now - timedelta(hours=1), "first_received_at": now - timedelta(hours=1),
                                         "due_at": now + timedelta(minutes=5)})
        fired = await deadlines.watch_once(d, "w1")
        await d[cases.CASES].insert_one({"_id": "case_wq2", "kind": "report", "schema_v": 1, "subject": "acc_y",
                                         "open": True, "state": "open", "severity": "L", "rev": 1, "links": {},
                                         "created_at": now, "first_received_at": now, "due_at": now + timedelta(hours=3)})
        again = await deadlines.watch_once(d, "w2")  # outstanding, w1 holds the slot: standby, no write
        q = (await cases.queues(d))["S0"]
        await d[cases.CASES].update_many({"_id": {"$in": ["case_wq1", "case_wq2"]}}, {"$set": {"open": False}})
        await deadlines.watch_once(d, "w1")  # nothing outstanding: frees its slot
        slot = await d[leases.LEASES].find_one({"kind": deadlines.KIND})
        return {"idle": idle, "fired": sorted(m for _, m in fired["fired"]), "second": again,
                "queue_flag": [q["escalated_p50"], q["escalated_p80"]], "slot_freed": cases._utc(slot["lease_until"]) < cases.clock()}

    out = run(go)
    _measure("idle_and_flag", out)
    assert out == {"idle": {"result": {}, "lease_docs_written": 0}, "fired": ["p50", "p80"], "second": {"standby": 1},
                   "queue_flag": [1, 1], "slot_freed": True}


# ---------------------------------------------------------------- the timezone matrix
def test_timezone_matrix_the_watcher_decides_in_utc_under_any_tz(st):  # noqa: F811
    db, _sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        mismatches, rows = 0, {}
        for tz in ("Asia/Kolkata", "UTC", "America/Los_Angeles"):
            now = cases.clock()
            plan = {"none": (10, 50), "p50": (60, 50), "both": (90, 10)}  # (elapsed min, remaining min)
            ids = {}
            for k, (el, rem) in plan.items():
                cid = f"case_tz{tz.replace('/', '')}{k}"
                await d[cases.CASES].insert_one({"_id": cid, "kind": "legal", "schema_v": 1, "subject": "acc_tz",
                                                 "open": True, "state": "open", "severity": "L", "rev": 1, "links": {},
                                                 "created_at": now - timedelta(minutes=el),
                                                 "first_received_at": now - timedelta(minutes=el),
                                                 "due_at": now + timedelta(minutes=rem)})
                ids[k] = cid
            await d[leases.LEASES].update_many({"kind": deadlines.KIND},  # the previous --once run's slot expires
                                               {"$set": {"lease_until": cases.clock() - timedelta(seconds=1)}})
            p = _watcher(db.name, f"tz-{tz}", env={"TZ": tz}, once=True)
            p.communicate(timeout=60)
            got = {}
            for k, cid in ids.items():
                e = (await d[cases.CASES].find_one({"_id": cid})).get("escalations") or {}
                got[k] = sorted(m for m in ("p50", "p80") if e.get(m))
            want = {"none": [], "p50": ["p50"], "both": ["p50", "p80"]}
            mismatches += sum(got[k] != want[k] for k in want)
            rows[tz] = got
            await d[cases.CASES].update_many({"_id": {"$in": list(ids.values())}}, {"$set": {"open": False}})
        return {"mismatches": mismatches, "rows": rows}

    out = run(go)
    _measure("tz_matrix", out)
    assert out["mismatches"] == 0


# ---------------------------------------------------------------- D-93 carry 1: legal remove_avatar crash rounds
class Killed(Exception):
    pass


def test_d93_legal_remove_avatar_20_crash_rounds(st):  # noqa: F811
    _db, sink, _fake = st
    points = ("prepared", "locked", "legal_hold", "effect_profile", "effect", "committed", "reviewed")

    async def go(c):
        d = identity_routes.db()
        _, lid, _, _ = await member(c, sink, "t20w4l@example.com", "Legal")
        world(lid)
        await legal_lead(d, lid)
        grant = await staff.live_grant(d, lid)
        viol, outcomes, kills = [], {}, 0
        for i in range(20):
            budgets.reset()
            _, bid, bh, asset = await member(c, sink, f"t20w4b{i}@example.com", "Bilal")
            world(lid, bid)
            point = points[i % len(points)]
            cid = (await intake(d, lid, bh, instruction="remove_avatar"))["case_id"]
            now = cases.clock()
            await d[cases.CASES].update_one({"_id": cid}, {"$set": {"claim": {"by": lid, "fence": 1,
                                                                               "until": now + timedelta(minutes=15)}}})
            rev = await prev_of(bid)
            body = {"action": "remove_avatar", "reason_code": "legal", "expected_rev": 0, "expected_profile_rev": rev}
            key = f"ravk-{i}-{time.time_ns()}"
            did = actions.decision_id(cid, 0, lid, key)

            def boom(p=point):
                raise Killed(p)
            try:
                await actions.apply(d, grant, cid, body, key, {point: boom})
            except Killed:
                kills += 1
            if i % 2:
                try:
                    await actions.apply(d, grant, cid, body, key)
                except actions.Refused:
                    pass
            else:
                await actions.reconcile_once(d, "test", older_than=timedelta(0))
            D = await d[actions.DECISIONS].find_one({"_id": did}) or {}
            case = await d[cases.CASES].find_one({"_id": cid})
            p = await profiles.get(profiles.db(), bid)
            a = await uploads.db()[uploads.ASSETS].find_one({"_id": asset}, {"state": 1})
            hold = await uploads.db()["storage_holds"].find_one({"_id": actions.legal_hold_id(cid)})
            step, av_ = p["profile_rev"] - rev, profiles._fields(p)["avatar"]["value"]
            s_ = D.get("state", "none")
            outcomes[s_] = outcomes.get(s_, 0) + 1
            if s_ == "applied":
                ok = (av_ is None and a["state"] == "revoked" and step == 1 and not case["open"]
                      and case["legal"]["state"] == "applied" and hold and not hold.get("released_at")
                      and D.get("fresh_denied_at") and D.get("downstream_done_at"))
            else:
                ok = s_ in ("aborted", "none") and av_ is not None and a["state"] != "revoked" and step == 0 and \
                    case["open"] and not (hold and not hold.get("released_at"))
            if not ok or case.get("acting") or await actions.reconcile_once(d, "test", older_than=timedelta(0)):
                viol.append({"round": i, "point": point, "state": s_, "step": step, "asset": a["state"]})
        return {"rounds": 20, "kills": kills, "outcomes": outcomes, "violations": viol}

    out = run(go)
    _measure("d93_remove_avatar_crash", out)
    assert out["kills"] == 20 and out["violations"] == [], out
