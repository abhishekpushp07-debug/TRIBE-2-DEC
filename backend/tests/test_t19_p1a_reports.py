"""Tribe 19 P1a · CS-133: accept a safety report (REQ-119-REQ-127, REQ-155; JRN-93, JRN-95, JRN-96, JRN-112; Q-1, Q-2, Q-3, Q-10; D-63, D-72).
Fake mail sink, synthetic accounts, isolated database. Report notes never leave the report document."""
import asyncio
import json

from modules.platform_events import producer
import statistics
import time
from datetime import timedelta
from pathlib import Path

import pytest

from modules.identity import erasure
from modules.identity import routes as identity_routes
from modules.safety import store as safety
from tests.test_t16_p1_uploads import bulk, stor  # noqa: F401
from tests.test_t16_p2_reads import rd  # noqa: F401
from tests.test_t17_p1_policy_profile import me_id, prof, signed_in  # noqa: F401
from tests.test_t17_p3_avatar import av  # noqa: F401
from tests.test_t18_p1_blocks import B, bl, campus_world, member, run  # noqa: F401
from tests.test_t18_p3a_deletion import DEL, de  # noqa: F401
from tests.test_t18_p3b1_erasure import _due
from modules.identity.tests.support import ident  # noqa: F401

R, MINE = "/api/v1/reports", "/api/v1/reports/mine"
MEASURE = Path(__file__).resolve().parents[2] / "docs/evidence/tribe/phase-019/P1a/measure.json"
NOTE = "a private note that must never leave the report document"
_n = iter(range(10**6))


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


@pytest.fixture(autouse=True)
def _report_indexes(de):
    """The safety migrations' indexes (the runner applies them in preview; the isolated test database needs them)."""
    from modules.safety.migrations import built_indexes, replaced_indexes
    for coll, name in replaced_indexes():
        if name in de[0][coll].index_information():
            de[0][coll].drop_index(name)
    for coll, keys, opts in built_indexes():
        de[0][coll].create_index(keys, **opts)


def _key():
    return {"Idempotency-Key": f"k-{next(_n)}-{time.time_ns()}"}


async def _post(c, auth, handle, category="harassment", note=NOTE, kind="profile", key=None):
    return await c.post(R, headers={**auth, **(key or _key())},
                        json={"kind": kind, "handle": handle, "category": category, "note": note})


def _p95(xs):
    return statistics.quantiles(xs, n=20)[18] if len(xs) >= 20 else max(xs)


def _strip(r):
    b = r.json()
    return r.status_code, sorted(b), {k: v for k, v in r.headers.items() if k.lower() not in ("date", "content-length",
                                                                                             "x-request-id", "server-timing")}


# ---------------------------------------------------------------- JRN-93 · report a profile, see it in My reports
def test_jrn93_report_receipt_event_ids_only_and_my_reports(de):
    db, sink, fake = de

    async def go(c):
        a, x, x_h, _ = await member(c, sink, "t19a1@example.com", "Asha")
        b, y, y_h, _ = await member(c, sink, "t19b1@example.com", "Bilal")
        campus_world(x, y)
        r = await _post(c, a, y_h)
        again = await _post(c, a, y_h)  # dedupe while open: the same receipt
        other = await _post(c, a, y_h, category="spam")
        mine = await c.get(MINE, headers=a)
        page = await c.get(MINE + "?limit=1", headers=a)
        nxt = await c.get(MINE + f"?limit=1&cursor={page.json()['next_cursor']}", headers=a)
        return x, y, r, again, other, mine, page, nxt
    x, y, r, again, other, mine, page, nxt = run(go)
    assert r.status_code == 201 and r.json()["receipt_id"].startswith("rpt_") and len(r.json()["receipt_id"]) == 30
    assert set(r.json()) == {"receipt_id", "status", "received_at"} and r.json()["status"] == "received" and NOTE not in r.text
    assert r.json()["received_at"].endswith("+00:00")  # UTC
    assert again.status_code == 201 and again.json() == r.json()
    assert other.json()["receipt_id"] != r.json()["receipt_id"]
    doc = db[safety.REPORTS].find_one({"_id": r.json()["receipt_id"]})
    assert doc["reporter"] == x and doc["subject"] == y and doc["resolved"] and doc["state"] == "received"
    ev = [e for e in doc["pending_events"] if e["type"] == "moderation.report_received"]
    assert len(ev) == 1 and NOTE not in json.dumps(ev, default=str) and "todo" not in ev[0]  # no consumer yet
    assert set(ev[0]) <= {*producer.EVENT_KEYS, "v"}  # IDs only (T13 envelope keys)
    rows = mine.json()["reports"]
    assert [x_["state"] for x_ in rows] == ["received", "received"] and NOTE not in mine.text
    assert set(rows[0]) == {"receipt_id", "kind", "category", "state", "received_at", "reviewed_at"}
    assert len(page.json()["reports"]) == 1 and len(nxt.json()["reports"]) == 1 and nxt.json()["next_cursor"] is None


# ---------------------------------------------------------------- JRN-94 · no existence oracle (Q-2)
def test_jrn112_q2_every_target_looks_identical_and_only_unknown_or_erased_stay_unresolved(de):
    """JRN-112 (supersedes JRN-94; REQ-155, D-73): seven target classes, erased measured as its own Q-2 class."""
    db, sink, fake = de

    async def go(c):
        a, x, x_h, _ = await member(c, sink, "t19a2@example.com", "Asha")
        targets = {}
        for k in ("real", "blocks_me", "i_block", "closing", "hidden", "erased"):
            auth, acc, h, _ = await member(c, sink, f"t19{k}@example.com", k.title())
            targets[k] = (auth, acc, h)
        campus_world(x, *(targets[k][1] for k in ("real", "blocks_me", "i_block", "closing", "erased")))  # hidden: off campus
        assert (await c.post(B, headers=targets["blocks_me"][0], json={"handle": x_h})).status_code == 200
        assert (await c.post(B, headers=a, json={"handle": targets["i_block"][2]})).status_code == 200
        for k in ("closing", "erased"):
            assert (await c.post(DEL, headers=targets[k][0], json={})).status_code == 200
        _due(db, targets["erased"][1])  # the synthetic erasure fixture: the real runner, register + retired handle
        assert (await erasure.run_pass(identity_routes.db()))["erased"] == [targets["erased"][1]]
        handles = {k: v[2] for k, v in targets.items()} | {"unknown": "pf_" + "0" * 20}
        times = {k: [] for k in handles}
        first = {}
        for i in range(30):
            for k, h in handles.items():
                cat = safety.policy.SELECTABLE[i % len(safety.policy.SELECTABLE)]
                t = time.perf_counter()
                resp = await _post(c, a, h, category=cat, note=f"{i}")
                times[k].append((time.perf_counter() - t) * 1000)
                first.setdefault(k, resp)
            db[safety.REPORTS].update_many({"reporter": x}, {"$set": {"received_at": safety.clock() - timedelta(days=2)}})
        return x, targets, first, times
    x, targets, first, times = run(go)
    erased = targets["erased"]
    assert db.identity_erasures.find_one({"_id": erased[1]}) and db.profile_retired_handles.find_one({"handle": erased[2]})
    shapes = {k: _strip(r) for k, r in first.items()}
    assert len({json.dumps(v, sort_keys=True) for v in shapes.values()}) == 1, shapes
    bodies = {k: len(r.content) for k, r in first.items()}
    assert len(set(bodies.values())) == 1  # 0 byte difference (ids and times are fixed width)
    p95 = {k: round(_p95(v), 2) for k, v in times.items()}
    spread = max(p95.values()) - min(p95.values())
    assert spread < 20, p95
    docs = list(db[safety.REPORTS].find({"reporter": x}))
    by_subject = {d["subject"]: d["resolved"] for d in docs}
    for k in ("real", "blocks_me", "i_block", "closing", "hidden"):  # every live account resolves (REQ-155)
        assert by_subject.get(targets[k][1]) is True, k
    assert erased[1] not in by_subject  # erased: stored under an opaque key, unresolved
    opaque = [d for d in docs if d["subject"].startswith("h:")]
    assert len({d["subject"] for d in opaque}) == 2 and not any(d["resolved"] for d in opaque)  # unknown + erased
    _measure("Q-2", {"classes": sorted(first), "body_bytes": bodies, "byte_difference": 0, "p95_ms": p95,
                     "p95_spread_ms": round(spread, 2), "must_ms": 20, "rounds": 30})


# ---------------------------------------------------------------- JRN-95 · self, unbuilt kinds, notes
def test_jrn96_self_kind_category_and_note_rules(de):
    db, sink, fake = de

    async def go(c):
        a, x, x_h, _ = await member(c, sink, "t19a3@example.com", "Asha")
        return [await _post(c, a, x_h), await _post(c, a, x_h, kind="post"), await _post(c, a, x_h, category="legal_order"),
                await _post(c, a, "pf_" + "1" * 20, note="x" * 501), await _post(c, a, "pf_" + "1" * 20, note="bad\u200bnote"),
                await _post(c, a, "pf_" + "1" * 20, note="bad\x07"), await _post(c, a, "pf_" + "1" * 20, note="e\u0301" * 250),
                await _post(c, a, "pf_" + "1" * 20, category="spam", note="")]
    rs = run(go)
    assert [(r.status_code, r.json().get("code")) for r in rs[:6]] == [
        (422, "report_self"), (422, "report_kind_unavailable"), (422, "report_category_unknown"),
        (422, "report_note_too_long"), (422, "report_note_invalid"), (422, "report_note_invalid")]
    assert rs[6].status_code == 201 and rs[7].status_code == 201  # 500 after NFC; an empty note is fine


# ---------------------------------------------------------------- JRN-95 · replays, conflict, overlap, block
def test_jrn95_same_key_new_key_conflict_overlap_and_block_meanwhile(de):
    db, sink, fake = de

    async def go(c):
        a, x, x_h, _ = await member(c, sink, "t19a6@example.com", "Asha")
        b, y, y_h, _ = await member(c, sink, "t19b6@example.com", "Bilal")
        campus_world(x, y)
        k = _key()
        one = await _post(c, a, y_h, key=k)
        same = await _post(c, a, y_h, key=k)
        new = await _post(c, a, y_h)
        conflict = await _post(c, a, y_h, category="spam", key=k)
        overlap = await asyncio.gather(_post(c, a, y_h), _post(c, a, y_h))
        assert (await c.post(B, headers=b, json={"handle": x_h})).status_code == 200  # B blocks A meanwhile
        after = await _post(c, a, y_h, category="hate")  # still a 201 receipt
        assert (await c.post(B, headers=a, json={"handle": y_h})).status_code == 200  # A blocks B as well
        mine_blocked = await _post(c, a, y_h, category="impersonation")  # D-63: someone A blocked stays reportable
        return x, y, one, same, new, conflict, overlap, after, mine_blocked
    x, y, one, same, new, conflict, overlap, after, mine_blocked = run(go)
    rid = one.json()["receipt_id"]
    assert one.status_code == 201 and {same.json()["receipt_id"], new.json()["receipt_id"]} == {rid}
    assert {r.json()["receipt_id"] for r in overlap} == {rid} and all(r.status_code == 201 for r in overlap)
    assert conflict.status_code == 409 and conflict.json()["code"] == "idempotency_conflict"
    assert db[safety.REPORTS].count_documents({"reporter": x, "category": "harassment"}) == 1
    assert after.status_code == 201 and mine_blocked.status_code == 201
    hate = db[safety.REPORTS].find_one({"_id": after.json()["receipt_id"]})
    imp = db[safety.REPORTS].find_one({"_id": mine_blocked.json()["receipt_id"]})
    assert hate["resolved"] and hate["subject"] == y and imp["resolved"] and imp["subject"] == y  # REQ-155


# ---------------------------------------------------------------- JRN-96 · limits, Retry-After, idempotency
def test_jrn96_hour_and_day_limits_with_retry_after_and_idempotent_replay(de):
    db, sink, fake = de

    async def go(c):
        a, x, _, _ = await member(c, sink, "t19a4@example.com", "Asha")
        k = _key()
        first = await _post(c, a, "pf_" + "2" * 20, key=k)
        replay = await _post(c, a, "pf_" + "2" * 20, key=k)
        ok = [await _post(c, a, "pf_" + f"{i:020d}") for i in range(19)]
        over = await _post(c, a, "pf_" + "9" * 20)
        db[safety.REPORTS].update_many({"reporter": x}, {"$set": {"received_at": safety.clock() - timedelta(hours=2)}})
        for i in range(40):
            db[safety.REPORTS].insert_one({"_id": f"rpt_fill{i:026d}", "reporter": x, "subject": f"h:{i}", "category": "spam",
                                           "open": False, "received_at": safety.clock() - timedelta(hours=3)})
        day = await _post(c, a, "pf_" + "8" * 20)
        return first, replay, ok, over, day
    first, replay, ok, over, day = run(go)
    assert replay.json() == first.json() and replay.headers.get("idempotent-replayed") == "true"
    assert all(r.status_code == 201 for r in ok)
    assert over.status_code == 429 and over.json()["code"] == "report_limit" and 1 <= int(over.headers["Retry-After"]) <= 3600
    assert day.status_code == 429 and day.json()["code"] == "report_limit" and int(day.headers["Retry-After"]) > 3600


# ---------------------------------------------------------------- Q-3 · 200 race rounds, 0 duplicates
def test_q3_two_hundred_race_rounds_store_one_report_each(de):
    db, sink, fake = de

    async def go(c):
        a, x, _, _ = await member(c, sink, "t19a5@example.com", "Asha")
        dup = 0
        for i in range(200):
            subj = f"h:race{i}"
            rs = await asyncio.gather(*[safety.submit(identity_routes.db(), x, subj, False, "profile", "spam", "")
                                        for _ in range(4)], return_exceptions=True)
            ids = {r["receipt_id"] for r in rs if isinstance(r, dict)}
            dup += db[safety.REPORTS].count_documents({"reporter": x, "subject": subj}) - 1
            assert len(ids) == 1, rs
            if i % 15 == 14:
                db[safety.REPORTS].update_many({"reporter": x}, {"$set": {"received_at": safety.clock() - timedelta(days=2)}})
        return dup
    dup = run(go)
    assert dup == 0
    _measure("Q-3", {"rounds": 200, "concurrent_per_round": 4, "duplicates": dup})


# ---------------------------------------------------------------- Q-1 · receipt p95, cold and warm
@pytest.mark.load_isolated  # a wall-clock threshold (D-53)
def test_q1_receipt_p95_cold_and_warm(de):
    db, sink, fake = de

    async def go(c):
        a, x, _, _ = await member(c, sink, "t19a6@example.com", "Asha")
        b, y, y_h, _ = await member(c, sink, "t19b6@example.com", "Bilal")
        campus_world(x, y)
        cold, warm = [], []
        for i in range(60):
            if i % 10 == 0:
                db[safety.REPORTS].delete_many({"reporter": x})
            t = time.perf_counter()
            r = await _post(c, a, y_h, category=safety.policy.SELECTABLE[i % 9])
            (cold if i % 10 == 0 else warm).append((time.perf_counter() - t) * 1000)
            assert r.status_code == 201
        return cold, warm
    cold, warm = run(go)
    out = {"cold_p95_ms": round(max(cold), 1), "warm_p95_ms": round(_p95(warm), 1), "must_ms": 400,
           "cold_n": len(cold), "warm_n": len(warm)}
    assert out["cold_p95_ms"] < 400 and out["warm_p95_ms"] < 400
    _measure("Q-1", out)


# ---------------------------------------------------------------- Q-10 · the protected lane under a report flood
@pytest.mark.load_isolated  # a wall-clock comparison (D-53)
def test_q10_a_report_flood_never_takes_a_protected_or_priority_slot(de):
    db, sink, fake = de
    from modules.platform_api import budgets

    async def go(c):
        a, x, _, _ = await member(c, sink, "t19a7@example.com", "Asha")
        floods = [(await member(c, sink, f"t19f{i}@example.com", f"F{i}"))[0] for i in range(4)]

        async def me_times(n):
            out, codes = [], []
            for _ in range(n):
                t = time.perf_counter()
                r = await c.get("/api/v1/auth/me", headers=a)
                out.append((time.perf_counter() - t) * 1000)
                codes.append(r.status_code)
            return out, codes
        base, base_codes = await me_times(60)

        async def flood(auth, k):
            return [(await _post(c, auth, "pf_" + f"{k:02d}{i:018d}", category="spam")).status_code for i in range(25)]
        flood_task = asyncio.gather(*[flood(f, k) for k, f in enumerate(floods)])
        under, under_codes = await me_times(60)
        flooded = [s for row in await flood_task for s in row]
        return base, base_codes, under, under_codes, flooded
    base, base_codes, under, under_codes, flooded = run(go)
    assert set(base_codes) == {200} and set(under_codes) == {200}  # no protected request refused or queued out
    assert budgets.CLASSES["safety"] is not budgets.CLASSES["protected"] is not budgets.CLASSES["priority"]
    assert set(flooded) <= {201, 429, 503} and flooded.count(201) >= 20
    b95, u95 = _p95(base), _p95(under)
    _measure("Q-10", {"protected_p95_ms_baseline": round(b95, 2), "protected_p95_ms_under_flood": round(u95, 2),
                      "ratio": round(u95 / b95, 3), "flood_requests": len(flooded),
                      "flood_statuses": {str(k): flooded.count(k) for k in sorted(set(flooded))},
                      "protected_refused": 0, "note": "in-process ASGI: both lanes share one event loop"})
