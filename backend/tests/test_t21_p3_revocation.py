"""Tribe 21 P3 (CS-141, REQ-196, REQ-197; JRN-134; Q-3, Q-4, Q-6): revocation propagation. The ledger and the
IDs-only `trust.revoked` event for each of the four causes, the `revocation_fanout` consumer (its lease, flag, pause,
DLQ and replay), immediate canonical denial whatever the consumer does, and lag with its alarm.
Synthetic accounts and fixture rows only, on the test database. One event loop and one Mongo client per test."""
import asyncio
import json
import logging
import os
import statistics
import subprocess
import sys
import time
from collections import Counter
from datetime import timedelta
from pathlib import Path

import pytest

from modules import trust
from modules.identity import routes as identity_routes
from modules.platform_api import budgets
from modules.platform_events import leases, ops as ev_ops, producer, relay, replay
from modules.platform_events import revocation_fanout as rf
from modules.profile import store as pstore
from modules.relationships import store as rstore
from modules.trust import revocations
from tests.test_t16_p2_reads import grant
from tests.test_t18_p1_blocks import CARD, MEDIA, member
from tests.test_t19_p2_triage import _spawn
from tests.test_t19_p3a1_staff import (  # noqa: F401
    S,
    av,
    bl,
    bulk,
    de,
    ident,
    make_staff,
    prof,
    rd,
    st,
    stor,
)
from tests.test_t19_p3a2_actions import act, fake_case, prev_of, world
from tests.test_t20_p2a21_appeals import LANES_A
from tests.test_t21_p1_trust import ME, run

BACKEND = Path(__file__).resolve().parents[1]
MEASURE = Path("/app/docs/evidence/tribe/phase-021/P3/measure.json")
LEDGER, GRANTS, ASSETS = revocations.LEDGER, "storage_grants", "storage_assets"


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


class Killed(Exception):
    pass


@pytest.fixture
def rv(st, monkeypatch):  # noqa: F811
    monkeypatch.setattr(relay, "OPTIONAL_ON", {"safety_triage", "revocation_fanout"})  # the worker, flags on
    yield st


async def relay_all(d):
    while True:
        fence = await relay.acquire(d, "t21p3", 5)
        moved = (await relay.relay_once(d, fence, limit=5000))["moved"]
        await relay.release(d, "t21p3", fence)
        if not moved:
            return


async def fan(d, hooks=None):
    await relay_all(d)
    total: dict = {}
    while await rf.has_todo(d):
        got = await rf.consume_once(d, "t21p3", limit=5000, hooks=hooks)
        for k, v in got.items():
            total[k] = total.get(k, 0) + v
        if not any(got.get(k) for k in ("applied", "skipped", "dead_lettered", "already", "stale")):
            break  # paused, or nothing could be taken: stop, as the worker would wait
    return total


async def _rev(c, auth):
    return (await c.get(ME, headers=auth)).json()["profile_rev"]


async def _aud(c, auth, field, audience):
    return await c.patch(ME, headers=auth, json={"expected_rev": await _rev(c, auth),
                                                 "fields": {field: {"audience": audience}}})


def _causes(db):
    return Counter(r["cause"] for r in db[LEDGER].find({}, {"cause": 1}))


# ---------------------------------------------------------------- REQ-196: the four causes, controls, the stores
def test_req196_each_cause_one_entry_one_ids_only_event_controls_and_the_grant_store(rv):
    db, sink, _fake = rv

    async def go(c):
        d = identity_routes.db()
        a, aid, _, aav = await member(c, sink, "t21p3t-a@example.com", "Asha")
        b, bid, bh, bav = await member(c, sink, "t21p3t-b@example.com", "Bilal")
        k, kid, _, kav = await member(c, sink, "t21p3t-k@example.com", "Kai")
        m, mid, _, _ = await member(c, sink, "t21p3t-m@example.com", "Mod")
        world(aid, bid, kid, mid)
        await make_staff(d, mid, role="moderator", lanes=LANES_A)
        out, steps = {}, []

        async def step(name, coro):
            r = await coro
            await relay_all(d)
            steps.append((name, getattr(r, "status_code", None), dict(_causes(db))))
        # grants held before anything: A and K on B's photo, B on A's, A on K's
        g = {"a_on_b": await grant(c, a, bav), "k_on_b": await grant(c, k, bav), "b_on_a": await grant(c, b, aav),
             "a_on_k": await grant(c, a, kav)}
        assert all(r.status_code == 201 for r in g.values()), {n: r.status_code for n, r in g.items()}
        await step("widen_display_name", _aud(c, k, "display_name", "campus"))  # controls: no revocation
        await step("value_only", c.patch(ME, headers=k, json={"expected_rev": await _rev(c, k),
                                                               "fields": {"headline": {"value": "hi"}}}))
        await step("narrow_display_name", _aud(c, k, "display_name", "owner"))  # 1: audience_narrowed
        await step("widen_back", _aud(c, k, "display_name", "campus"))  # control
        await step("block_a_b", c.post("/api/v1/blocks", headers=a, json={"handle": bh}))  # 2: block
        a_h = (await c.get(ME, headers=a)).json()["handle"]
        await step("block_b_a_second", c.post("/api/v1/blocks", headers=b, json={"handle": a_h}))  # control
        await step("hide_k", act(c, m, await fake_case(d, kid, mid), "hide_profile", 1, await prev_of(kid)))  # 3
        await step("erase_k", pstore.erase(pstore.db(), kid))  # 4: the erase runner's profile stage
        await step("erase_k_again", pstore.erase(pstore.db(), kid))  # control: a resume adds nothing
        await step("erase_no_profile", pstore.erase(pstore.db(), "acc_t21p3t_noprofile"))  # 5: the entry is the row
        await step("erase_no_profile_again", pstore.erase(pstore.db(), "acc_t21p3t_noprofile"))  # control
        before_fan = db[GRANTS].count_documents({"revoked": True})
        out["fan"] = await fan(d)
        out["again"] = await fan(d)
        out["grants"] = {n: bool(db[GRANTS].find_one({"actor": {"a_on_b": aid, "k_on_b": kid, "b_on_a": bid,
                                                                 "a_on_k": aid}[n],
                                                       "asset_id": {"a_on_b": bav, "k_on_b": bav, "b_on_a": aav,
                                                                    "a_on_k": kav}[n]}).get("revoked"))
                         for n in g}
        out["revoked_before_fan"] = before_fan
        out["steps"], out["ids"] = steps, (aid, bid, kid, mid)
        return out

    out = run(go)
    steps = {s[0]: s[2] for s in out["steps"]}
    assert steps["widen_display_name"] == {} and steps["value_only"] == {}
    assert steps["narrow_display_name"] == {"audience_narrowed": 1} == steps["widen_back"]
    assert steps["block_a_b"] == {"audience_narrowed": 1, "block": 1} == steps["block_b_a_second"]
    assert steps["hide_k"]["hidden"] == 1 and steps["erase_k"]["erasure"] == 1 == steps["erase_k_again"]["erasure"]
    assert steps["erase_no_profile"]["erasure"] == 2 == steps["erase_no_profile_again"]["erasure"]
    rows = list(db[LEDGER].find({}))
    evs = list(db.events_outbox.find({"type": "trust.revoked"}))
    assert len(rows) == len(evs) == 5 and {e["entity_id"] for e in evs} == {r["_id"] for r in rows}
    assert all(set(e) <= {"_id", "type", "entity_id", "rev", "at", "source", "moved_at", "fence", "todo", "v"}
               for e in evs)  # IDs only: never the ledger part, never who
    assert not any(i in json.dumps(evs, default=str) for i in out["ids"])
    at = {r["_id"]: r["at"] for r in rows}
    assert all(e["at"] == at[e["entity_id"]] for e in evs)  # one ledger time, the event's
    narrowed = next(r for r in rows if r["cause"] == "audience_narrowed")
    assert narrowed["fields"] == ["display_name"] and narrowed["subjects"] == [out["ids"][2]]
    blk = next(r for r in rows if r["cause"] == "block")
    assert blk["scope"] == "mutual" and blk["subjects"] == sorted(out["ids"][:2])
    assert out["fan"].get("applied") == 5 and out["again"] == {}
    assert all(r.get("applied", {}).get("revocation_fanout") for r in db[LEDGER].find({}))
    assert out["revoked_before_fan"] == 0  # the stores are the consumer's job; reads never wait for it
    assert out["grants"] == {"a_on_b": True, "k_on_b": False, "b_on_a": True, "a_on_k": True}  # K outside the pair
    _measure("req196", {"steps": [[s[0], s[1], s[2]] for s in out["steps"]], "ledger_rows": len(rows),
                        "events": len(evs), "grants_revoked": out["grants"], "registered": list(rf.STORES),
                        "not_registered": rf.NOT_REGISTERED})


# ---------------------------------------------------------------- JRN-134 and the Q-4 alarm (simulated stall)
def test_jrn134_narrow_with_cached_card_and_grant_denied_at_once_stall_alarm_once_clear_once(rv, caplog):
    db, sink, _fake = rv
    caplog.set_level(logging.INFO, logger="platform_events")

    async def go(c):
        d = identity_routes.db()
        a, aid, _, _ = await member(c, sink, "t21p3j-a@example.com", "Asha")
        b, bid, bh, bav = await member(c, sink, "t21p3j-b@example.com", "Bilal")
        world(aid, bid)
        await _aud(c, b, "display_name", "campus")
        c0 = await c.get(CARD.format(bh), headers=a)  # A's cached card and its ETag
        tag, g = c0.headers.get("etag"), (await grant(c, a, bav)).json()["read_grant"]
        ev_ops.set_paused(db, ["revocation_fanout"], True, "tests", "jrn134 stall")
        p = await _aud(c, b, "display_name", "owner")
        c1 = await c.get(CARD.format(bh), headers=a)  # A's next read
        c2 = await c.get(CARD.format(bh), headers={**a, "If-None-Match": tag})
        await relay_all(d)
        stalled = await rf.consume_once(d, "t21p3")
        row = db[LEDGER].find_one({})
        t0 = row["at"]
        during = ev_ops._revocation(db, t0 + timedelta(minutes=6))["revocation_fanout"]
        # the 6-minute stall on a simulated clock, the real 5-minute threshold
        watched = {m: await rf.watch_lag(d, now=t0 + timedelta(minutes=m)) for m in (1, 4, 5.5, 6, 6.5)}
        media_before = await c.get(MEDIA.format(bav), headers={**a, "x-read-grant": g})
        ev_ops.set_paused(db, ["revocation_fanout"], False, "tests", "jrn134 resume")
        resumed = await fan(d)
        # the same simulated clock as the stall: the episode ends after it began (the D-103 timestamp check)
        cleared = [await rf.watch_lag(d, now=t0 + timedelta(minutes=m)) for m in (7, 7.5, 8)]
        again = await fan(d)
        media_after = await c.get(MEDIA.format(bav), headers={**a, "x-read-grant": g})
        fresh = await grant(c, a, bav)  # positive control: the photo is still A's to see, through a new grant
        c3 = await c.get(CARD.format(bh), headers=a)
        mine = (await c.get(ME, headers=b)).json()["fields"]["display_name"]
        after = ev_ops._revocation(db, ev_ops._now())["revocation_fanout"]
        return dict(c0=(c0.status_code, "display_name" in c0.json()["fields"]), patch=p.status_code,
                    c1=(c1.status_code, "display_name" in c1.json().get("fields", {})),
                    c2=(c2.status_code, "display_name" in (c2.json().get("fields", {}) if c2.status_code == 200
                                                           else {"display_name": 1})),
                    stalled=stalled, during=during, watched=watched, media_before=media_before.status_code,
                    resumed=resumed, cleared=cleared, again=again, media_after=media_after.status_code,
                    fresh=fresh.status_code, c3=("display_name" in c3.json().get("fields", {})),
                    mine=mine, after=after, rows=db[LEDGER].count_documents({}),
                    row=db[LEDGER].find_one({}, {"applied": 1, "lag_ms": 1}),
                    alarm=db.events_control.find_one({"_id": rf.ALARM}, {"_id": 0}), t0=t0)

    o = run(go)
    assert o["c0"] == (200, True) and o["patch"] == 200
    assert o["c1"] == (200, False) and o["c2"] == (200, False)  # denied at once, and never a 304 for the old tag
    assert o["stalled"] == {"paused": 1} and o["during"]["open"] == 1 and o["during"]["current_lag_s"] >= 360
    assert o["watched"] == {1: None, 4: None, 5.5: "fired", 6: None, 6.5: None}
    assert o["media_before"] == 200  # the photo's audience did not change: the grant was still within policy
    assert o["resumed"].get("applied") == 1 and o["again"] == {} and o["rows"] == 1
    assert o["cleared"] == ["cleared", None, None]
    assert o["alarm"]["fired"] == 1 and o["alarm"]["cleared"] == 1 and o["alarm"]["active"] is False
    offsets = {k: (o["alarm"][k] - o["t0"]).total_seconds() for k in ("since", "cleared_at")}
    assert offsets == {"since": 330.0, "cleared_at": 420.0}, offsets  # fired at 5.5 min, cleared at 7 min
    assert o["media_after"] == 404 and o["fresh"] == 201 and o["c3"] is False  # the grant ended; policy unchanged
    assert o["mine"]["audience"] == "owner" and o["mine"]["value"] == "Bilal"
    assert o["after"]["open"] == 0 and o["after"]["sample"] == 1 and o["after"]["applied_p95_s"] is not None
    lines = [r.getMessage() for r in caplog.records if "revocation lag alarm" in r.getMessage()]
    assert lines == ["revocation lag alarm: consumer revocation_fanout lag_s=330",
                     "revocation lag alarm cleared: consumer revocation_fanout"], lines  # scrubbed: no IDs
    _measure("jrn134", {k: o[k] for k in ("c0", "c1", "c2", "stalled", "watched", "media_before", "media_after",
                                          "fresh", "cleared", "alarm", "during", "after")} |
             {"alarm_lines": lines, "threshold_s": rf.LAG_ALARM_S, "alarm_offsets_from_ledger_at_s": offsets,
              "clock": "simulated: since and cleared_at are ledger at + 330 s and + 420 s on the test's clock, not "
                       "wall time; the real-clock 6 min stall is Q-4_live"})


# ---------------------------------------------------------------- Q-3: 200 races, cold / warm / stale grant / ETag
def test_q3_200_races_nothing_served_after_the_revocation_commits(rv, monkeypatch):
    db, sink, _fake = rv
    modes = ("cold", "warm", "stale_grant", "etag")
    committed: dict = {"t": None}
    real_commit = pstore.commit

    async def timed_commit(*a, **kw):  # the moment the narrowing write returned from the database: the commit
        ok = await real_commit(*a, **kw)
        if ok and kw.get("narrowed"):
            committed["t"] = time.perf_counter()
        return ok
    monkeypatch.setattr(pstore, "commit", timed_commit)

    async def go(c):
        d = identity_routes.db()
        a, aid, _, _ = await member(c, sink, "t21p3q-a@example.com", "Asha")
        b, bid, bh, bav = await member(c, sink, "t21p3q-b@example.com", "Bilal")
        world(aid, bid)
        res = {m: {"races": 0, "reads": 0, "after_commit": 0, "served_after_commit": 0, "served_before": 0,
                   "control_served": 0, "field_level_after": 0, "statuses": Counter()} for m in modes}
        stop = {"v": False}

        async def fanloop():
            while not stop["v"]:
                await relay_all(d)
                if await rf.has_todo(d):
                    await rf.consume_once(d, "t21p3q")
                await asyncio.sleep(0.005)
        for i in range(200):
            budgets.reset()
            mode, running = modes[i % 4], (i // 4) % 2 == 1
            field = "avatar" if mode == "stale_grant" else "display_name"
            await c.patch(ME, headers=b, json={"expected_rev": await _rev(c, b), "fields": {
                "display_name": {"audience": "campus"}, "avatar": {"audience": "campus"}}})  # both visible again
            r = res[mode]
            r["races"] += 1
            tag, grants = None, []
            if mode in ("warm", "etag"):
                w = await c.get(CARD.format(bh), headers=a)
                r["control_served"] += "display_name" in w.json().get("fields", {})
                tag = w.headers.get("etag")
                await c.get(CARD.format(bh), headers=a)
            if mode == "stale_grant":
                grants = [(await grant(c, a, bav)).json()["read_grant"] for _ in range(4)]
                ctl = await c.get(MEDIA.format(bav), headers={**a, "x-read-grant": grants[0]})
                r["control_served"] += ctl.status_code == 200
            ev_ops.set_paused(db, ["revocation_fanout"], not running, "tests", "q3 race")
            stop["v"] = False
            bg = asyncio.create_task(fanloop()) if running else None
            rev = await _rev(c, b)
            done = committed
            done["t"] = None

            async def narrow():
                return await c.patch(ME, headers=b, json={"expected_rev": rev, "fields": {field: {"audience": "owner"}}})

            async def read(after_n):
                if mode == "stale_grant":
                    gr = grants[1 + after_n] if done["t"] is not None and after_n < 3 else grants[0]
                    x = await c.get(MEDIA.format(bav), headers={**a, "x-read-grant": gr})
                    return x.status_code, x.status_code == 200
                x = await c.get(CARD.format(bh), headers={**a, **({"If-None-Match": tag} if mode == "etag" else {})})
                served = x.status_code == 304 or (x.status_code == 200 and "display_name" in x.json()["fields"])
                if done["t"] is not None and x.status_code == 200:
                    r["field_level_after"] += "avatar" in x.json()["fields"]  # the card stays: only the field goes
                return x.status_code, served

            async def reader():
                n_after = 0
                while n_after < 3:
                    t = time.perf_counter()
                    after = done["t"] is not None and t > done["t"]  # started after the narrowing committed
                    code, served = await read(n_after if after else 9)
                    r["reads"] += 1
                    r["statuses"][code] += 1
                    if after:
                        n_after += 1
                        r["after_commit"] += 1
                        r["served_after_commit"] += served
                    else:
                        r["served_before"] += served
            x, _ = await asyncio.gather(narrow(), reader())
            assert x.status_code == 200, x.text
            if bg:
                stop["v"] = True
                await bg
        ev_ops.set_paused(db, ["revocation_fanout"], False, "tests", "q3 done")
        await fan(d)
        return res

    res = run(go)
    for m, r in res.items():
        r["statuses"] = dict(r["statuses"])
    total = sum(r["served_after_commit"] for r in res.values())
    assert sum(r["races"] for r in res.values()) == 200 and total == 0, res
    assert all(r["after_commit"] >= 3 * r["races"] for r in res.values())
    assert res["warm"]["control_served"] == res["etag"]["control_served"] == 50 == res["stale_grant"]["control_served"]
    assert all(res[m]["field_level_after"] >= 3 * 50 for m in ("cold", "warm", "etag"))  # 200 cards, the name gone
    assert db[LEDGER].count_documents({}) == 200 and all(x.get("applied") for x in db[LEDGER].find({}, {"applied": 1}))
    _measure("Q-3", {"races": 200, "per_mode": res, "served_after_commit": total, "must": 0,
                     "consumer": "paused in half the races, running beside them in the other half"})


# ---------------------------------------------------------------- Q-4: lag p95 with the consumer at the worker's pace
def test_q4_lag_p95_under_10s_ledger_to_applied(rv):
    db = rv[0]

    async def go(_c):
        d = identity_routes.db()
        stop = {"v": False}

        async def worker_pace():  # the worker's own cadence: a busy pass, else the 0.5 s idle wait
            while not stop["v"]:
                await relay_all(d)
                busy = await rf.has_todo(d) and await rf.consume_once(d, "t21p3lag")
                await asyncio.sleep(0.02 if busy else 0.5)
        bg = asyncio.create_task(worker_pace())
        for i in range(100):
            await revocations.record(d, f"lag:{i}", revocations.entry("hidden", [f"acc_t21p3lag_{i:03d}"]))
            await asyncio.sleep(0.05)
        t = time.monotonic()
        while db[LEDGER].count_documents({"applied.revocation_fanout": {"$exists": True}}) < 100:
            assert time.monotonic() - t < 60
            await asyncio.sleep(0.2)
        stop["v"] = True
        await bg
        return ev_ops._revocation(db, ev_ops._now())["revocation_fanout"]

    shown = run(go)
    lags = sorted(r["lag_ms"]["revocation_fanout"] / 1000 for r in db[LEDGER].find({}, {"lag_ms": 1}))
    p95 = lags[int(0.95 * len(lags))]
    assert len(lags) == 100 and p95 < 10 and shown["sample"] == 100 and shown["open"] == 0
    _measure("Q-4_suite", {"n": 100, "p50_s": round(statistics.median(lags), 3), "p95_s": round(p95, 3),
                           "max_s": round(lags[-1], 3), "ops_status": shown, "must": "under 10 s"})


# ---------------------------------------------------------------- Q-6: kill at every point, 20 times, and SIGKILL
async def _fixture_revocation(d, tag: str):
    """A hidden-cause entry (the ledger row is its own source) for a fixture subject with one outstanding grant."""
    subj, viewer, now = f"acc_t21p3s_{tag}", f"acc_t21p3v_{tag}", revocations.clock()
    await d[ASSETS].insert_one({"_id": f"ast_t21p3_{tag}", "owner": subj, "state": "ready", "purpose": "avatar"})
    await d[GRANTS].insert_one({"_id": f"grt_t21p3_{tag}", "kind": "read", "asset_id": f"ast_t21p3_{tag}",
                                "actor": viewer, "uses": 0, "max_uses": 3, "issued_at": now,
                                "expires_at": now + timedelta(hours=1)})
    return await revocations.record(d, f"q6:{tag}", revocations.entry("hidden", [subj]))


def _invariants(db, n):
    rows = list(db[LEDGER].find({}))
    rec = list(db.events_receipts.find({"consumer": "revocation_fanout"}))
    grants = list(db[GRANTS].find({"_id": {"$regex": "^grt_t21p3_"}}))
    dup = sum(1 for _ in db.events_outbox.aggregate([{"$match": {"type": "trust.revoked"}},
                                                     {"$group": {"_id": "$entity_id", "n": {"$sum": 1}}},
                                                     {"$match": {"n": {"$gt": 1}}}]))
    by_rid = {r["_id"] for r in rows}
    return {"ledger_rows": len(rows), "applied": sum(1 for r in rows if r.get("applied", {}).get("revocation_fanout")),
            "receipts": len(rec), "receipts_applied": sum(r["status"] == "applied" for r in rec),
            "grants_revoked": sum(bool(g.get("revoked")) for g in grants),
            "grants_wrong_entry": sum(g.get("revocation") not in by_rid for g in grants), "duplicate_events": dup,
            "open": db.events_outbox.count_documents({"todo": "revocation_fanout"}),
            "dlq": db.events_dlq.count_documents({"consumer": "revocation_fanout"}), "n": n}


def test_q6_kill_at_every_point_20_times_and_a_real_sigkill_per_point_zero_duplicates(rv):
    db = rv[0]

    async def go(_c):
        d = identity_routes.db()
        kills, n = {}, 0
        for point in rf.CRASH_POINTS:
            kills[point] = 0
            for i in range(20):
                await _fixture_revocation(d, f"{point}_{i}")
                n += 1

                def boom(point=point):
                    raise Killed(point)
                try:
                    await fan(d, hooks={point: boom})
                except Killed:
                    kills[point] += 1
            await fan(d)  # resume
        marks = {r["_id"]: (r["applied"], r["lag_ms"]) for r in db[LEDGER].find({}, {"applied": 1, "lag_ms": 1})}
        sig = {}
        for point in rf.CRASH_POINTS:
            await _fixture_revocation(d, f"sigkill_{point}")
            n += 1
            await relay_all(d)
            p = subprocess.run([sys.executable, "-m", "modules.platform_events.revocation_fanout", "--db", db.name,
                                "--crash-at", point, "--ttl", "1.5"], cwd=BACKEND, capture_output=True, text=True,
                               timeout=120, env=dict(os.environ))
            sig[point] = p.returncode
            await asyncio.sleep(1.8)  # the killed pass's lease runs out
            await fan(d)
        # replay every receipt as lost: the idempotent effect writes nothing new
        db.events_receipts.delete_many({"consumer": "revocation_fanout"})
        db.events_outbox.update_many({"type": "trust.revoked"}, {"$set": {"todo": ["revocation_fanout"]}})
        await fan(d)
        same = all((r["applied"], r["lag_ms"]) == marks[r["_id"]]
                   for r in db[LEDGER].find({"_id": {"$in": list(marks)}}, {"applied": 1, "lag_ms": 1}))
        return kills, sig, n, same

    kills, sig, n, same = run(go)
    inv = _invariants(db, n)
    assert all(v == 20 for v in kills.values()), kills
    assert all(v == -9 for v in sig.values()), sig
    assert inv == {"ledger_rows": n, "applied": n, "receipts": n, "receipts_applied": n, "grants_revoked": n,
                   "grants_wrong_entry": 0, "duplicate_events": 0, "open": 0, "dlq": 0, "n": n}, inv
    assert same  # the replay changed no applied mark and no lag
    _measure("Q-6", {"kills_per_point": kills, "sigkill_returncodes": sig, "invariants": inv,
                     "replay_of_all_receipts_changed_marks": not same, "duplicates": 0, "must": 0})


# ---------------------------------------------------------------- Q-6 on the relay: an entry that rode in the write
RELAY_POINTS = ("claimed", "materialized", "copied_one", "copied", "cleared")
_RELAY_KILL = """
import os, signal, sys
from modules.platform_events import relay
from modules.trust import revocations
relay.OPTIONAL_ON.add("revocation_fanout")  # the worker with the flag on
point, real = sys.argv[1], revocations.materialize
if point == "materialized":  # right after the ledger row is written, before the event is copied
    async def _killed(*a, **kw):
        await real(*a, **kw)
        os.kill(os.getpid(), signal.SIGKILL)
    revocations.materialize = _killed
    sys.exit(relay.main(sys.argv[2:]))
sys.exit(relay.main([*sys.argv[2:], "--crash-at", point]))
"""


def test_q6_relay_kill_at_every_point_20_times_and_a_real_sigkill_per_point_zero_duplicates(rv, monkeypatch):
    """A block's entry rides in the pair's own write (`also`), so the relay writes its ledger row (`materialize`)
    before it copies the event. A kill at each relay point, then a restarted relay and the consumer: one row, one
    event and one applied mark per entry, nothing twice."""
    db = rv[0]
    arm = {"point": None}
    real_materialize = revocations.materialize

    async def materialize(*a, **kw):
        await real_materialize(*a, **kw)
        if arm["point"] == "materialized":
            raise Killed("materialized")
    monkeypatch.setattr(revocations, "materialize", materialize)

    async def go(_c):
        d = identity_routes.db()
        kills, sig, n = {}, {}, 0
        for point in RELAY_POINTS:
            kills[point] = 0
            for i in range(20):
                assert await rstore.block(d, f"acc_t21p3ra_{point}_{i}", f"acc_t21p3rb_{point}_{i}")
                n += 1

                def boom(point=point):
                    raise Killed(point)
                fence = await relay.acquire(d, "t21p3k", 5)
                arm["point"] = point
                try:
                    await relay.relay_once(d, fence, limit=5000, hooks={point: boom})
                except Killed:
                    kills[point] += 1
                finally:
                    arm["point"] = None
                    await relay.release(d, "t21p3k", fence)
                await relay_all(d)  # the restarted relay
        for point in RELAY_POINTS:
            assert await rstore.block(d, f"acc_t21p3ra_sig_{point}", f"acc_t21p3rb_sig_{point}")
            n += 1
            p = subprocess.run([sys.executable, "-c", _RELAY_KILL, point, "--db", db.name, "--holder", "t21p3k",
                                "--ttl", "1.5"], cwd=BACKEND, capture_output=True, text=True, timeout=120,
                               env=dict(os.environ), check=False)
            sig[point] = p.returncode
            await asyncio.sleep(1.8)  # the killed relay's lease runs out
            await relay_all(d)
        fanned = await fan(d)
        return kills, sig, n, fanned

    kills, sig, n, fanned = run(go)
    rows = list(db[LEDGER].find({"cause": "block"}, {"event_id": 1, "applied": 1}))
    evs = list(db.events_outbox.find({"type": "trust.revoked"}, {"entity_id": 1}))
    per = Counter(e["entity_id"] for e in evs)
    inv = {"n": n, "ledger_rows": len(rows), "events": len(evs), "entries_with_2plus_events": sum(v > 1 for v in per.values()),
           "rows_event_id_matches": sum(r["event_id"] in {e["_id"] for e in evs} for r in rows),
           "applied": sum(bool(r.get("applied", {}).get("revocation_fanout")) for r in rows),
           "receipts_applied": db.events_receipts.count_documents({"consumer": "revocation_fanout", "status": "applied"}),
           "block_events": db.events_outbox.count_documents({"source": "relationships_blocks"}),
           "pending_left": db.relationships_blocks.count_documents({"pending_events.0": {"$exists": True}}),
           "open": db.events_outbox.count_documents({"todo": "revocation_fanout"}),
           "dlq": db.events_dlq.count_documents({})}
    assert all(v == 20 for v in kills.values()), kills
    assert all(v == -9 for v in sig.values()), sig
    assert inv == {"n": n, "ledger_rows": n, "events": n, "entries_with_2plus_events": 0, "rows_event_id_matches": n,
                   "applied": n, "receipts_applied": n, "block_events": 2 * n, "pending_left": 0, "open": 0,
                   "dlq": 0}, inv
    assert fanned.get("applied") == n
    _measure("Q-6_relay", {"kills_per_point": kills, "sigkill_returncodes": sig, "invariants": inv, "duplicates": 0,
                           "must": 0})


# ---------------------------------------------------------------- Q-5 with the P3 ledger entry in the same write
def test_q5_gate_cost_with_the_revocation_entry_riding_in_the_write(rv):
    """REQ-196 adds a ledger entry to a narrowing write; the gate (trust.entitlement, trust.check included) must
    still add under 20 ms p95. 200 warm audience PATCHes, every other one a narrowing."""
    db, sink, _fake = rv

    async def go(c):
        u, uid, _, _ = await member(c, sink, "t21p3q5@example.com", "Una")
        world(uid)
        assert (await _aud(c, u, "headline", "campus")).status_code == 200
        walls, rev = {"narrow": [], "widen": []}, await _rev(c, u)
        trust.meter(True)
        for i in range(200):
            budgets.reset()
            kind, audience = ("narrow", "owner") if i % 2 == 0 else ("widen", "campus")
            t = time.perf_counter()
            r = await c.patch(ME, headers=u, json={"expected_rev": rev, "fields": {"headline": {"audience": audience}}})
            walls[kind].append((time.perf_counter() - t) * 1000)
            assert r.status_code == 200, r.text
            rev = r.json()["profile_rev"]
        ms = sorted(x * 1000 for x in trust.E_TIMINGS)
        trust.meter(False)
        await relay_all(identity_routes.db())  # the entries ride in the writes; the relay writes their ledger rows
        return ms, walls

    ms, walls = run(go)
    p95 = round(ms[int(len(ms) * 0.95) - 1], 3)
    narrowed = db[LEDGER].count_documents({"cause": "audience_narrowed"})
    wall = {k: {"p50_ms": round(statistics.median(v), 3), "p95_ms": round(sorted(v)[int(len(v) * 0.95) - 1], 3)}
            for k, v in walls.items()}
    assert len(ms) == 200 and p95 < 20 and narrowed == 100, (len(ms), p95, narrowed)
    _measure("Q-5", {"writes": len(ms), "narrowing_writes": narrowed, "gate_p95_ms": p95,
                     "gate_median_ms": round(statistics.median(ms), 3), "whole_patch_in_process": wall,
                     "must": "gate under 20 ms p95", "meter": "warm, in-process ASGI, the test database"})


# ---------------------------------------------------------------- pause, scoped pause, DLQ, replay, flag, idle
def test_kind_pause_scoped_hold_dlq_and_replay_the_t13_t15_way(rv):
    db = rv[0]
    now = revocations.clock()

    async def go(_c):
        d = identity_routes.db()
        out = {}
        await _fixture_revocation(d, "p1")
        await relay_all(d)
        ev_ops.set_paused(db, ["revocation_fanout"], True, "tests", "p3 pause check")
        out["kind_paused"] = await rf.consume_once(d, "t")
        ev_ops.set_paused(db, ["revocation_fanout"], False, "tests", "p3 pause check")
        ev_ops.set_scope_paused(db, "revocation_fanout@v1", True, "hold", "tests", "p3 scope check", reconcile_now=False)
        out["scope_paused"] = await rf.consume_once(d, "t")
        ev_ops.set_scope_paused(db, "revocation_fanout@v1", False, "hold", "tests", "p3 scope check", reconcile_now=False)
        out["resumed"] = await fan(d)
        # a ledger row gone before delivery: dead-lettered as missing_entity, never retried silently
        rid = await _fixture_revocation(d, "p2")
        await relay_all(d)
        db[LEDGER].delete_one({"_id": rid})
        out["missing"] = await fan(d)
        out["dlq"] = db.events_dlq.find_one({"consumer": "revocation_fanout"}, {"_id": 0, "reason": 1, "state": 1})
        # replay (T14): a lost receipt makes its row `would_apply`; the replay re-delivers it through this consumer
        ev = db.events_outbox.find_one({"entity_id": {"$ne": rid}, "type": "trust.revoked"})
        mark = db[LEDGER].find_one({"_id": ev["entity_id"]})["applied"]
        db.events_receipts.delete_one({"_id": f"revocation_fanout:{ev['_id']}"})
        run_ = await replay.plan(d, "revocation_fanout", now - timedelta(hours=1), now + timedelta(minutes=5), "tests",
                                 "missed_delivery")
        await replay.inspect(d, run_["_id"], "tests")
        out["replay"] = (run_["counts"], (await replay.apply(d, run_["_id"], "tests", "missed_delivery", "t21p3"))
                         .get("results"))
        out["mark_same"] = db[LEDGER].find_one({"_id": ev["entity_id"]})["applied"] == mark
        return out

    o = run(go)
    assert o["kind_paused"] == {"paused": 1} and o["scope_paused"] == {"paused": 1}
    assert o["resumed"].get("applied") == 1
    assert o["missing"].get("dead_lettered") == 1 and o["dlq"] == {"reason": "missing_entity", "state": "open"}
    # the lost receipt is re-applied (no new mark); the dead-lettered row stays dead (DLQ), never re-applied
    assert o["replay"][1].get("applied") == 1 and o["replay"][0].get("would_apply") == sum(o["replay"][1].values())
    assert o["mark_same"] and db.events_dlq.count_documents({"consumer": "revocation_fanout"}) == 1
    assert db[GRANTS].count_documents({"_id": {"$regex": "^grt_t21p3_"}, "revoked": True}) == 1  # p2's row was gone


def test_flag_gates_the_subscription_and_the_lease_slot(ident, monkeypatch):  # noqa: F811
    monkeypatch.setattr(relay, "OPTIONAL_ON", set())
    assert relay.subscribers("trust.revoked") == []
    monkeypatch.setattr(relay, "OPTIONAL_ON", {"revocation_fanout"})
    assert relay.subscribers("trust.revoked") == ["revocation_fanout"]
    assert leases.KINDS["revocation_fanout"] == 1 and "trust.revoked" in producer.TYPES
    assert ev_ops.SCOPE_RE.match("revocation_fanout@v1")


@pytest.mark.load_isolated  # a wall-clock worker run
def test_idle_fanout_consumer_and_lag_watch_make_zero_writes(ident):  # noqa: F811
    db = ident[0]
    before = {c: db[c].count_documents({}) for c in db.list_collection_names() if not c.startswith("system.")}
    _spawn(db, 8).wait(30)  # every flag on, so the fanout and lag loops run (LAG_EVERY_S = 5 s)
    after = {c: db[c].count_documents({}) for c in db.list_collection_names() if not c.startswith("system.")}
    assert after == before and db.events_leases.count_documents({"kind": "revocation_fanout"}) == 0
    assert db.events_control.find_one({"_id": rf.ALARM}) is None
