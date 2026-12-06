"""Tribe 20 P2a2-1 · CS-137: notices and appeal submission (REQ-166-REQ-169, REQ-173; JRN-118, JRN-119; Q-4, Q-8;
D-89), and the safety.0009-0012 migrations. One event loop and one Mongo client per test."""
import asyncio
import json
import time
import unicodedata
from datetime import timedelta
from pathlib import Path

import httpx
from fastapi.exceptions import RequestValidationError
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo.errors import DuplicateKeyError

from modules.identity import routes as identity_routes
from modules.identity.tests.support import ENV, H
from modules.identity.tests.support import app as id_app
from modules.platform_api import budgets
from modules.platform_api.budgets import BudgetMiddleware
from modules.platform_api.idempotency import IdempotencyMiddleware
from modules.platform_api.problems import validation_problem
from modules.platform_flags.guard import problem_404
from modules.platform_schema import ledger, runner
from modules.platform_schema.registry import discover
from modules.platform_storage import routes as storage_routes
from modules.profile import routes as profile_routes
from modules.safety import (
    actions,
    appeal_routes,
    appeals,
    cases,
    policy,
    staff,
    staff_routes,
)
from modules.safety import routes as reports_routes
from tests.test_t19_p1a_reports import _post
from tests.test_t19_p3a1_staff import (  # noqa: F401
    S,
    _bytes,
    av,
    bl,
    bulk,
    de,
    ident,
    make_staff,
    member,
    prof,
    rd,
    st,
    stor,
    triage,
)
from tests.test_t19_p3a2_actions import act, prev_of, world

MEASURE = Path("/app/docs/evidence/tribe/phase-020/P2a2-1/measure.json")
NOTE = "reporter note: repeated abusive messages"
STAFF_NOTE = "staff note: seen the thread"
LANES_A = ["L", "S0", "S1", "S2", "S3", "A"]
N = 200
_seq = iter(range(10**9))


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


def run(fn):
    async def go():
        budgets.reset()
        a = id_app()
        for r in (profile_routes.router, profile_routes.cards, storage_routes.router, reports_routes.router,
                  staff_routes.router, appeal_routes.router):
            a.include_router(r)
        a.add_exception_handler(RequestValidationError, validation_problem)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=BudgetMiddleware(IdempotencyMiddleware(a))),
                                     base_url="http://t", headers=H, timeout=120) as c:
            return await fn(c)
    return asyncio.run(go())


def _k(tag="apl"):
    return {"Idempotency-Key": f"{tag}-{next(_seq)}-{time.time_ns()}"}


async def appeal(c, auth, did, statement="I think this was a mistake", key=None):
    return await c.post(f"{S}/appeals", headers={**auth, **(key or _k())},
                        json={"decision_id": did, "statement": statement})


def _scan(bodies: list[str], needles: list[str]) -> list[str]:
    """Q-8: every needle found in any notices or appeals body (IDs, handles, notes, counts)."""
    return sorted({n for b in bodies for n in needles if n and n in b})


# ---------------------------------------------------------------- JRN-118 · JRN-119 · Q-8, through the real flow
def test_jrn118_notice_then_jrn119_appeal_races_and_window_close(st, monkeypatch):  # noqa: F811 - the shared `st` fixture
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        r, rid, rh, _ = await member(c, sink, "t20p2r@example.com", "Rita")
        b, bid, bh, _ = await member(c, sink, "t20p2b@example.com", "Bilal")
        m, mid, _, _ = await member(c, sink, "t20p2m@example.com", "Mod")
        o, oid, _, _ = await member(c, sink, "t20p2o@example.com", "Omar")
        world(rid, bid, mid, oid)
        await make_staff(d, mid, lanes=LANES_A)
        await make_staff(d, oid, lanes=LANES_A)
        await _post(c, r, bh, category="harassment", note=NOTE)
        await triage(d)
        cl = (await c.post(f"{S}/claims", headers=m)).json()["claim"]
        orig = cl["case_id"]
        res = await act(c, m, orig, "hide_profile", cl["rev"], await prev_of(bid), note=STAFF_NOTE)
        assert res.status_code == 200, res.text
        did = res.json()["decision_id"]
        dec = await d[actions.DECISIONS].find_one({"_id": did})
        bodies = []

        # JRN-118: B's notice
        n = await c.get(f"{S}/notices/mine", headers=b)
        assert n.status_code == 200 and n.headers["cache-control"] == "no-store", n.text
        bodies.append(n.text)
        [one] = n.json()["notices"]
        decided = appeals._utc(dec["at"])
        assert one == {"decision_id": did, "action": "hide_profile", "reason_code": "harassment",
                       "decided_at": one["decided_at"], "appeal_window_ends_at": one["appeal_window_ends_at"],
                       "appeal": None}
        assert appeals.datetime.fromisoformat(one["decided_at"]) == decided
        assert appeals.datetime.fromisoformat(one["appeal_window_ends_at"]) == decided + timedelta(days=14)
        assert (await c.get(f"{S}/notices/mine", headers=r)).json() == {"notices": [], "next_cursor": None}

        # the canonical 404 for anyone but the subject, byte-identical to an unknown decision
        other = await appeal(c, r, did)
        unknown = await appeal(c, b, "dec_" + "0" * 32)
        assert other.status_code == 404 and _bytes(other) == _bytes(unknown)
        assert _bytes(other) == _bytes(problem_404(f"{S}/appeals"))  # the same bytes as an unknown route

        # statement rules: 1,000 after NFC; control and hidden characters refused
        for text, code in (("x" * 1001, "statement_too_long"), ("hi\u200bthere", "statement_invalid"),
                           ("bell\x07", "statement_invalid")):
            e = await appeal(c, b, did, text)
            assert e.status_code == 422 and e.json()["code"] == code, e.text
        assert (await c.post(f"{S}/appeals", headers=b, json={"decision_id": did})).status_code == 428

        # JRN-119: twice with the same key, a mismatched body, two overlapping, then across the close
        k1 = _k()
        nfd = unicodedata.normalize("NFD", "Café, please review") + "x" * 981
        a1 = await appeal(c, b, did, nfd, key=k1)
        a2 = await appeal(c, b, did, nfd, key=k1)
        assert a1.status_code == 201 and a2.status_code == 201 and a2.headers.get("idempotent-replayed") == "true"
        aid = a1.json()["appeal_id"]
        assert a1.json()["status"] == "submitted" and a2.json() == a1.json()
        bodies += [a1.text, a2.text]
        mism = await appeal(c, b, did, "another body", key=k1)
        assert mism.status_code == 409 and mism.json()["code"] == "idempotency_conflict"
        o1, o2 = await asyncio.gather(appeal(c, b, did, key=_k()), appeal(c, b, did, key=_k()))
        assert {o1.status_code, o2.status_code} == {200} and o1.json()["appeal_id"] == o2.json()["appeal_id"] == aid
        bodies += [o1.text, o2.text]

        stored = await d[cases.CASES].find_one({"_id": aid})
        assert stored["kind"] == "appeal" and stored["severity"] == "A" and stored["open"]
        assert stored["statement"] == unicodedata.normalize("NFC", nfd) and len(stored["statement"]) == 1000
        assert stored["due_at"] == stored["received_at"] + timedelta(days=7)
        assert mid in stored["excluded_staff"] and oid not in stored["excluded_staff"]
        assert (await d[cases.CASES].find_one({"_id": orig}))["appeal_lock"] == aid

        late = decided + timedelta(days=14, seconds=1)
        monkeypatch.setattr(appeals, "clock", lambda: late)
        again = await appeal(c, b, did, nfd, key=k1)
        assert again.status_code == 201 and again.json()["appeal_id"] == aid  # the sealed first answer
        await d["api_idempotency"].delete_many({})  # past the 24 h T11 record: the key kept on the appeal answers
        again2 = await appeal(c, b, did, nfd, key=k1)
        assert again2.status_code == 200 and again2.json()["appeal_id"] == aid, again2.text
        closed = await appeal(c, b, did, key=_k())
        assert closed.status_code == 409 and closed.json()["code"] == "appeal_window_closed"
        assert await d[cases.CASES].count_documents({"kind": "appeal"}) == 1
        bodies += [again.text, again2.text]

        # the decider never gets the appeal; another moderator does, and B sees In review (REQ-173)
        assert (await c.post(f"{S}/claims", headers=m)).json()["claim"] is None
        got = (await c.post(f"{S}/claims", headers=o)).json()["claim"]
        assert got["case_id"] == aid and got["severity"] == "A"
        st_ = (await c.get(f"{S}/notices/mine", headers=b)).json()["notices"][0]["appeal"]
        assert st_["status"] == "in_review" and st_["in_review_at"] and st_["submitted_at"]
        bodies.append(json.dumps(st_))
        q = (await c.get(f"{S}/queues", headers=o)).json()["queues"]
        assert list(q) == list(policy.QUEUES) and q["A"]["open"] == 1

        # the locked original case takes no new action, even if it were open and claimed again
        now = cases.clock()
        await d[cases.CASES].update_one({"_id": orig}, {"$set": {"open": True, "claim": {
            "by": oid, "fence": 9, "until": now + timedelta(minutes=5)}}})
        cur = await d[cases.CASES].find_one({"_id": orig})
        locked = await act(c, o, orig, "dismiss", cur["rev"], await prev_of(bid), code="no_violation")
        assert locked.status_code == 409 and locked.json()["code"] == "case_changed"
        await d[cases.CASES].update_one({"_id": orig}, {"$set": {"open": False, "claim": None}})

        # Q-8 over every notices and appeals body
        needles = [rid, rh, mid, oid, NOTE, STAFF_NOTE, "report_count", "reporters", "note", "count", "staff",
                   "statement", "reporter"]
        found = _scan(bodies, needles)
        assert found == [], found
        return {"bodies": len(bodies), "found": found}

    out = run(go)
    _measure("jrn118_119", {"pass": True, **out})


# ---------------------------------------------------------------- Q-4 · 200 rounds
async def _decision(d, sub, decider, at):
    n = next(_seq)
    cid, did = f"case_q4{n:06d}", f"dec_q4{n:026d}"
    await d[cases.CASES].insert_one({"_id": cid, "kind": "report", "schema_v": 1, "subject": sub, "open": False,
                                     "state": "closed", "severity": "S2", "due_at": at, "rev": 2, "links": {},
                                     "created_at": at, "decision_id": did})
    await d[actions.DECISIONS].insert_one({"_id": did, "state": "applied", "case_id": cid, "subject": sub,
                                           "action": policy.RESTRICTIVE[n % 3], "reason_code": "harassment",
                                           "staff": decider, "note": STAFF_NOTE, "at": at})
    return did


def _miss(fails, kind, step, bad):
    if bad:
        fails.append((kind, step))
    return int(bool(bad))


def test_q4_200_rounds_zero_extra_appeals_zero_wrong_window_decisions(st, monkeypatch):  # noqa: F811 - the shared `st` fixture
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        b, bid, _, _ = await member(c, sink, "t20q4b@example.com", "Bilal")
        world(bid)
        extra = wrong = 0
        fails = []
        real = appeals.clock
        for i in range(N):
            budgets.reset()
            monkeypatch.setattr(appeals, "clock", real)
            now = real()
            kind = i % 4
            if kind == 3:  # nothing yet, first request after the close: refused, nothing stored
                did = await _decision(d, bid, "acc_dec", now - timedelta(days=14, seconds=1 + i))
                r = await appeal(c, b, did)
                wrong += _miss(fails, kind, 1, not (r.status_code == 409 and r.json()["code"] == "appeal_window_closed"))
                extra += await d[cases.CASES].count_documents({"_id": appeals.appeal_id(did)})
                continue
            at = now - timedelta(days=13, hours=23, minutes=59) if kind == 2 else now - timedelta(days=i % 13)
            at = at.replace(microsecond=at.microsecond // 1000 * 1000)  # as Mongo stores it (ms)
            did = await _decision(d, bid, "acc_dec", at)
            k1 = _k("q4")
            if kind == 0:  # overlapping first requests under three keys: one creates, the others get it
                race = await asyncio.gather(appeal(c, b, did, f"round {i}", key=k1),
                                            *[appeal(c, b, did, f"race {i}", key=_k("q4")) for _ in range(2)])
                first = race[0]
                wrong += _miss(fails, kind, 2, sorted(r.status_code for r in race) != [200, 200, 201])
                wrong += _miss(fails, kind, 3, len({r.json().get("appeal_id") for r in race}) != 1)
            else:
                first = await appeal(c, b, did, f"round {i}", key=k1)
                wrong += _miss(fails, kind, 4, first.status_code != 201)
            aid = first.json().get("appeal_id")
            same = await appeal(c, b, did, f"round {i}", key=k1)
            mism = await appeal(c, b, did, f"other {i}", key=k1)
            wrong += _miss(fails, kind, 5, same.json().get("appeal_id") != aid or mism.json().get("code") != "idempotency_conflict")
            over = await asyncio.gather(*[appeal(c, b, did, f"over {i}", key=_k("q4")) for _ in range(3)])
            wrong += _miss(fails, kind, 6, any(r.status_code != 200 or r.json().get("appeal_id") != aid for r in over))
            ends = appeals.window_ends(at)
            if kind == 1:  # exactly at the close: closed for a new key; one microsecond before: still open
                monkeypatch.setattr(appeals, "clock", lambda e=ends: e - timedelta(microseconds=1))
                r = await appeal(c, b, did, key=_k("q4"))
                wrong += _miss(fails, kind, 7, not (r.status_code == 200 and r.json()["appeal_id"] == aid))
                monkeypatch.setattr(appeals, "clock", lambda e=ends: e)
            else:
                monkeypatch.setattr(appeals, "clock", lambda e=ends, s=1 + i: e + timedelta(seconds=s))
            replay = await appeal(c, b, did, f"round {i}", key=k1)
            await d["api_idempotency"].delete_many({})  # past the 24 h T11 record: the key kept on the appeal answers
            kept = await appeal(c, b, did, f"round {i}", key=k1)
            new = await appeal(c, b, did, key=_k("q4"))
            wrong += _miss(fails, kind, 8, replay.json().get("appeal_id") != aid or kept.json().get("appeal_id") != aid)
            wrong += _miss(fails, kind, 9, not (new.status_code == 409 and new.json()["code"] == "appeal_window_closed"))
            extra += await d[cases.CASES].count_documents({"kind": "appeal", "decision_id": did}) - 1
        total = await d[cases.CASES].count_documents({"kind": "appeal", "subject": bid})
        monkeypatch.setattr(appeals, "clock", real)
        pages, cur = [], None
        while True:  # Q-8 over every notice of the 200 rounds
            budgets.reset()
            r = await c.get(f"{S}/notices/mine", headers=b, params={"limit": 50, **({"cursor": cur} if cur else {})})
            pages.append(r.text)
            cur = r.json()["next_cursor"]
            if not cur:
                break
        found = _scan(pages, ["acc_dec", STAFF_NOTE, "note", "count", "staff", "reporter", "statement"])
        assert sum(len(json.loads(p)["notices"]) for p in pages) == N and found == [], found
        return {"q8_notices_scanned": N, "q8_found": found, "rounds": N, "extra_appeals": extra, "wrong_window_decisions": wrong, "appeals_stored": total,
                "expected_appeals": N - N // 4, "first_failures": fails[:6]}

    out = run(go)
    _measure("q4", out)
    assert out["extra_appeals"] == 0 and out["wrong_window_decisions"] == 0, out
    assert out["appeals_stored"] == out["expected_appeals"], out


# ---------------------------------------------------------------- notices: only restrictive applied, the cursor
def test_notices_list_only_applied_restrictive_decisions_with_a_cursor(st):  # noqa: F811 - the shared `st` fixture
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        b, bid, _, _ = await member(c, sink, "t20ncb@example.com", "Bilal")
        world(bid)
        now = cases.clock()
        mine = [await _decision(d, bid, "acc_dec", now - timedelta(hours=h)) for h in range(5)]
        await d[actions.DECISIONS].insert_many([
            {"_id": "dec_dismiss", "state": "applied", "subject": bid, "action": "dismiss", "reason_code": "spam",
             "staff": "acc_dec", "at": now},
            {"_id": "dec_prepared", "state": "prepared", "subject": bid, "action": "hide_profile",
             "reason_code": "spam", "staff": "acc_dec", "at": now},
            {"_id": "dec_aborted", "state": "aborted", "subject": bid, "action": "clear_fields",
             "reason_code": "spam", "staff": "acc_dec", "at": now}])
        seen, cur = [], None
        while True:
            r = await c.get(f"{S}/notices/mine", headers=b, params={"limit": 2, **({"cursor": cur} if cur else {})})
            assert r.status_code == 200, r.text
            seen += [x["decision_id"] for x in r.json()["notices"]]
            cur = r.json()["next_cursor"]
            if not cur:
                break
        assert seen == mine  # newest first, every one once
        bad = await c.get(f"{S}/notices/mine", headers=b, params={"cursor": "nope"})
        assert bad.status_code == 400 and bad.json()["code"] == "invalid_cursor"
        for did in ("dec_dismiss", "dec_prepared", "dec_aborted"):
            assert (await appeal(c, b, did)).status_code == 404
        return len(seen)

    assert run(go) == 5


# ---------------------------------------------------------------- the migration keeps every case
def test_migrations_0009_0011_keep_older_cases_and_replace_the_index():
    async def go():
        cl = AsyncIOMotorClient(ENV["MONGO_URL"], tz_aware=True)
        d = cl[f"t20p2a21_mig_{time.time_ns()}"]
        try:
            await cl.drop_database(d.name)
            now = cases.clock()
            olds = [{"_id": f"case_old{i}", "subject": f"acc_{i % 7}", "open": i < 7, "state": "open" if i < 7 else
                     "closed", "severity": "S2", "due_at": now, "rev": i, "links": {}, "created_at": now}
                    for i in range(30)]
            await d[cases.CASES].insert_many(olds)
            await d[cases.CASES].create_index([("subject", 1)], name="open_subject", unique=True,
                                              partialFilterExpression={"open": True})
            before = [x async for x in d[cases.CASES].find({}).sort("_id", 1)]
            migs = discover()
            await ledger.sync(d, migs)
            for mid in ("safety.0009_expand_cases_kind", "safety.0010_backfill_cases_kind",
                        "safety.0011_index_cases_open_report_subject"):
                out = await runner.run_one(d, next(m for m in migs if m.id == mid))
                assert out["state"] == "completed", out
            after = [x async for x in d[cases.CASES].find({}).sort("_id", 1)]
            assert [{k: v for k, v in x.items() if k not in ("kind", "schema_v")} for x in after] == before
            assert {(x["kind"], x["schema_v"]) for x in after} == {("report", 1)}
            idx = await d[cases.CASES].index_information()
            assert "open_report_subject" in idx and "open_subject" not in idx
            rec = await ledger.get(d, "safety.0011_index_cases_open_report_subject")
            assert rec["notes"]["replaced"] == {"index": "open_subject", "listed_before": True, "dropped": True,
                                                "listed_after": False}
            # appeal cases sit outside the rule; a second open report case for a subject is still refused
            await d[cases.CASES].insert_one({"_id": "apl_x", "kind": "appeal", "subject": "acc_0", "open": True})
            try:
                await d[cases.CASES].insert_one({"_id": "case_dup", "kind": "report", "subject": "acc_0", "open": True})
                dup = False
            except DuplicateKeyError:
                dup = True
            assert dup
            return {"cases_before": len(before), "cases_after": len(after), "intact": True}
        finally:
            await cl.drop_database(d.name)
            cl.close()
    out = asyncio.run(go())
    _measure("migration_scratch", out)


def test_policy_lane_a_claim_order_and_grants():
    assert policy.SEVERITY_ORDER.index("A") == 2 and policy.QUEUES[-1] == "A"
    assert staff._lanes(["A", "S3", "S0"]) == ["S0", "A", "S3"]
    assert "A" not in {s for s, _ in policy.TABLE.values()}
