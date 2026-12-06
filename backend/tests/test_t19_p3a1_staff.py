"""Tribe 19 P3a-1 · CS-135: staff grants, claims, queues and the audited case read (REQ-138-REQ-141, REQ-148;
JRN-102-JRN-104; Q-4, Q-5; D-72, D-74). One event loop and one Mongo client per test."""
import asyncio
import json
import logging
import re
import subprocess
import sys
import time
from datetime import timedelta
from pathlib import Path

import httpx
import pytest
from fastapi.exceptions import RequestValidationError

from modules.identity import routes as identity_routes
from modules.identity.tests.support import H, app as id_app, ident  # noqa: F401
from modules.platform_api import budgets
from modules.platform_api.budgets import BudgetMiddleware
from modules.platform_api.idempotency import IdempotencyMiddleware
from modules.platform_api.problems import validation_problem
from modules.platform_events import relay, safety_triage
from modules.platform_flags import cli as flags_cli, store as flags_store
from modules.platform_flags.guard import problem_404
from modules.platform_storage import routes as storage_routes
from modules.profile import routes as profile_routes
from modules.safety import cases, ops as safety_ops, routes as reports_routes, staff, staff_routes
from tests.test_t16_p2_reads import grant as read_grant
from tests.test_t17_p1_policy_profile import ME
from tests.test_t16_p1_uploads import bulk, stor  # noqa: F401
from tests.test_t16_p2_reads import rd  # noqa: F401
from tests.test_t17_p1_policy_profile import prof  # noqa: F401
from tests.test_t17_p3_avatar import av  # noqa: F401
from tests.test_t18_p1_blocks import bl, member  # noqa: F401
from tests.test_t18_p3a_deletion import de  # noqa: F401
from tests.test_t19_p1a_reports import _post

BACKEND = Path(__file__).resolve().parents[1]
MEASURE = Path("/app/docs/evidence/tribe/phase-019/P3a-1/measure.json")
S = "/api/v1/safety"
ROUTES = [("GET", f"{S}/staff/me"), ("GET", f"{S}/queues"), ("POST", f"{S}/claims"),
          ("POST", f"{S}/claims/case_x/renew"), ("DELETE", f"{S}/claims/case_x"), ("GET", f"{S}/cases/case_x")]
LANES = ["L", "S0", "S1", "S2", "S3"]


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


@pytest.fixture
def st(de, monkeypatch):
    db, sink, fake = de
    flags_cli.set_rule(db, "safety.console", "environment", "preview", True, "tests", "on in preview")
    monkeypatch.setattr(relay, "OPTIONAL_ON", {"safety_triage"})
    from modules.safety.migrations import built_indexes, replaced_indexes  # the safety indexes, as the schema runner builds them
    for coll, name in replaced_indexes():
        if name in db[coll].index_information():
            db[coll].drop_index(name)
    for coll, keys, opts in built_indexes():
        db[coll].create_index(keys, **opts)
    yield db, sink, fake


def run(fn):
    async def go():
        budgets.reset()
        a = id_app()
        for r in (profile_routes.router, profile_routes.cards, storage_routes.router, reports_routes.router,
                  staff_routes.router):
            a.include_router(r)
        a.add_exception_handler(RequestValidationError, validation_problem)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=BudgetMiddleware(IdempotencyMiddleware(a))),
                                     base_url="http://t", headers=H, timeout=120) as c:
            return await fn(c)
    return asyncio.run(go())


async def triage(d):
    while True:
        fence = await relay.acquire(d, "p3a1", 5)
        moved = (await relay.relay_once(d, fence, limit=5000))["moved"]
        await relay.release(d, "p3a1", fence)
        if not moved:
            break
    while await safety_triage.has_todo(d):
        await safety_triage.consume_once(d, "p3a1", limit=5000)


async def make_staff(d, acc, role="moderator", lanes=LANES):
    return await safety_ops.run(d, "staff", "tests", "p3a-1 grant check", sub="grant", account=acc, role=role,
                                lanes=lanes)


def _bytes(r):
    body = r.content if hasattr(r, "content") else r.body  # an httpx response, or the canonical JSONResponse itself
    return r.status_code, bytes(body), r.headers.get("content-type"), r.headers.get("cache-control")


# ---------------------------------------------------------------- JRN-102 · canonical 404, grant, revoke
def test_jrn102_non_staff_404_is_byte_identical_and_revocation_applies_to_the_next_request(st):
    db, sink, fake = st

    async def go(c):
        d = identity_routes.db()
        x, xid, _, _ = await member(c, sink, "t19s1@example.com", "Xena")
        canon = {p: _bytes(problem_404(p)) for _, p in ROUTES}
        out = {"anon": [], "member": []}
        for m, p in ROUTES:
            out["anon"].append(_bytes(await c.request(m, p, json={})))
            out["member"].append(_bytes(await c.request(m, p, headers=x, json={})))
        await make_staff(d, xid)
        me = await c.get(f"{S}/staff/me", headers=x)
        q = await c.get(f"{S}/queues", headers=x)
        await safety_ops.run(d, "staff", "tests", "p3a-1 revoke check", sub="revoke", account=xid)
        after = _bytes(await c.get(f"{S}/staff/me", headers=x))
        flags_cli.set_rule(db, "safety.console", "environment", "preview", False, "tests", "off")
        flags_store.reset_cache()  # the flag snapshot is cached for a few seconds in a running app
        await make_staff(d, xid)
        off = _bytes(await c.get(f"{S}/staff/me", headers=x))  # flag off: the same 404 even for staff
        return xid, canon, out, me, q, after, off
    xid, canon, out, me, q, after, off = run(go)
    for who in ("anon", "member"):
        for (m, p), got in zip(ROUTES, out[who]):
            want = canon[p]
            assert got[0] == 404 and got[1] == bytes(want[1]) and got[2] == want[2] and got[3] == want[3], (who, m, p)
    assert me.status_code == 200 and me.json() == {"role": "moderator", "lanes": ["S0", "L", "S1", "S2", "S3"],
                                                 "scope": "platform"}
    assert q.status_code == 200 and set(q.json()["queues"]) == set(LANES) | {"A"}  # T20 P2a2-1: + lane A
    assert after[:2] == (404, bytes(canon[f"{S}/staff/me"][1])) and off[:2] == after[:2]
    rows = list(db.identity_audit.find({"action": {"$in": ["safety_ops:staff_grant", "safety_ops:staff_revoke"]}}))
    assert [r["action"] for r in rows].count("safety_ops:staff_revoke") == 1
    assert all("@" not in json.dumps(r, default=str) for r in rows)


def test_staff_cli_audits_valid_calls_only_and_refuses_addresses_and_other_scopes(st):
    db, sink, fake = st

    def cli(*a):
        return subprocess.run([sys.executable, "-m", "modules.safety.ops", "staff", *a, "--db", db.name], cwd=BACKEND,
                              capture_output=True, text=True, timeout=60)

    async def go(c):
        _, xid, _, _ = await member(c, sink, "t19s2@example.com", "Yan")
        return xid
    xid = run(go)
    before = db.identity_audit.count_documents({"action": {"$regex": "^safety_ops:"}})
    bad = [cli("grant", "--account", xid, "--role", "moderator", "--lanes", "S0", "--operator", "a@b.example",
               "--reason", "address check"),
           cli("grant", "--account", xid, "--role", "boss", "--lanes", "S0", "--operator", "tests", "--reason", "bad role"),
           cli("grant", "--account", xid, "--role", "lead", "--lanes", "S9", "--operator", "tests", "--reason", "bad lane"),
           cli("grant", "--account", xid, "--role", "lead", "--lanes", "S0", "--scope", "campus", "--operator", "tests",
               "--reason", "campus scope"),
           cli("grant", "--account", "acc_nobody", "--role", "lead", "--lanes", "S0", "--operator", "tests",
               "--reason", "unknown account")]
    assert all(b.returncode == 2 for b in bad), [b.stdout for b in bad]
    assert db.identity_audit.count_documents({"action": {"$regex": "^safety_ops:"}}) == before  # invalid: no audit
    ok = cli("grant", "--account", xid, "--role", "lead", "--lanes", "S3,S0", "--operator", "tests", "--reason", "grant ok")
    ls = cli("list", "--operator", "tests", "--reason", "list check")
    rv = cli("revoke", "--account", xid, "--operator", "tests", "--reason", "revoke ok")
    assert ok.returncode == ls.returncode == rv.returncode == 0, ok.stdout + ok.stderr
    assert json.loads(ok.stdout)["granted"]["lanes"] == ["S0", "S3"] and xid in ls.stdout
    assert db.safety_staff.count_documents({}) == 0
    assert db.identity_audit.count_documents({"action": {"$regex": "^safety_ops:staff_"}}) == 3
    db.identity_erasures.insert_one({"_id": xid, "erased_at": cases.clock()})  # an erased account is never granted
    gone = cli("grant", "--account", xid, "--role", "lead", "--lanes", "S0", "--operator", "tests", "--reason", "erased account")
    assert gone.returncode == 2 and "account_unavailable" in gone.stdout
    assert db.identity_audit.count_documents({"action": {"$regex": "^safety_ops:staff_"}}) == 3


# ---------------------------------------------------------------- JRN-103 · Q-5 · S0 first under an S3 flood
def _flood(db, now):
    db[cases.CASES].delete_many({})
    docs = [{"_id": f"case_s3_{i:05d}", "subject": f"acc_f{i}", "open": True, "state": "open", "severity": "S3",
             "due_at": now + timedelta(days=7, seconds=i), "rev": 1, "report_count": 1, "links": {}, "created_at": now,
             "first_received_at": now} for i in range(5000)]
    docs += [{"_id": f"case_s0_{k}", "subject": f"acc_z{k}", "open": True, "state": "open", "severity": "S0",
              "due_at": now + timedelta(hours=2, minutes=m), "rev": 1, "report_count": 1, "links": {},
              "created_at": now, "first_received_at": now} for k, m in (("b", 20), ("a", 5), ("c", 40))]
    db[cases.CASES].insert_many(docs)


def test_jrn103_q5_three_s0_claims_come_first_earliest_due_three_runs(st):
    db, sink, fake = st
    runs = []
    for i in range(3):
        _flood(db, cases.clock())

        async def go(c):
            m, mid, _, _ = await member(c, sink, f"t19q5_{i}@example.com", "Mo")
            await make_staff(identity_routes.db(), mid)
            t0 = time.perf_counter()
            got = [(await c.post(f"{S}/claims", headers=m)).json()["claim"] for _ in range(4)]
            return got, (time.perf_counter() - t0) * 1000 / 4
        got, ms = run(go)
        runs.append({"order": [g["case_id"] for g in got], "ms_per_claim": round(ms, 2)})
    want = ["case_s0_a", "case_s0_b", "case_s0_c"]
    assert all(r["order"][:3] == want and r["order"][3].startswith("case_s3_") for r in runs), runs
    _measure("Q-5", {"runs": runs, "s0_first_pct": 100, "must_pct": 100, "queued": {"S3": 5000, "S0": 3}})


# ---------------------------------------------------------------- the claim race, renew, release, expiry
def test_claim_race_200_rounds_two_staff_zero_double_claims_then_renew_release_expiry(st, monkeypatch):
    db, sink, fake = st
    now = cases.clock()

    async def go(c):
        d = identity_routes.db()
        a, aid, _, _ = await member(c, sink, "t19r1@example.com", "Ana")
        b, bid, _, _ = await member(c, sink, "t19r2@example.com", "Ben")
        await make_staff(d, aid)
        await make_staff(d, bid)
        doubles = wins = 0
        for i in range(200):
            budgets.reset()  # the per-actor rate is not under test here: 400 claims in a few seconds
            await d[cases.CASES].delete_many({})
            await d[cases.CASES].insert_one({"_id": f"case_r{i}", "subject": "acc_r", "open": True, "severity": "S1",
                                             "due_at": now, "rev": 1, "report_count": 1, "links": {}, "created_at": now})
            ra, rb = await asyncio.gather(c.post(f"{S}/claims", headers=a), c.post(f"{S}/claims", headers=b))
            got = [r.json()["claim"] for r in (ra, rb) if r.json()["claim"]]
            wins += len(got)
            doubles += len(got) > 1
        case = await d[cases.CASES].find_one({})
        holder, other = (a, b) if case["claim"]["by"] == aid else (b, a)
        cid = case["_id"]
        renew_other = await c.post(f"{S}/claims/{cid}/renew", headers=other)
        renew_mine = await c.post(f"{S}/claims/{cid}/renew", headers=holder)
        read_other = await c.get(f"{S}/cases/{cid}", headers=other)
        rel_other = await c.delete(f"{S}/claims/{cid}", headers=other)
        rel_mine = await c.delete(f"{S}/claims/{cid}", headers=holder)
        again = (await c.post(f"{S}/claims", headers=other)).json()["claim"]  # released: back in the queue
        later = staff.clock() + timedelta(minutes=16)
        monkeypatch.setattr(staff, "clock", lambda: later)  # the claim expired: no write needed
        taken = (await c.post(f"{S}/claims", headers=holder)).json()["claim"]
        stale = await c.post(f"{S}/claims/{cid}/renew", headers=other)
        return doubles, wins, renew_other, renew_mine, read_other, rel_other, rel_mine, again, taken, stale, cid
    doubles, wins, ro, rm, rdo, relo, relm, again, taken, stale, cid = run(go)
    assert doubles == 0 and wins == 200
    assert ro.status_code == 404 and rm.status_code == 200 and rdo.status_code == 404 and relo.status_code == 404
    assert relm.status_code == 204 and again["case_id"] == cid and taken["case_id"] == cid
    assert taken["claim"]["fence"] > again["claim"]["fence"] and stale.status_code == 404
    _measure("claim_race", {"rounds": 200, "double_claims": doubles, "claims_won": wins, "must": 0})


# ---------------------------------------------------------------- JRN-104 · Q-4 · the audited case read
def test_jrn104_q4_case_read_shows_shared_fields_and_notes_never_reporter_identity(st, caplog):
    db, sink, fake = st
    caplog.set_level(logging.INFO)  # every app log line at the level the service runs at (driver DEBUG excluded)
    emails = ["t19rep1@example.com", "t19rep2@example.com"]

    async def go(c):
        d = identity_routes.db()
        reps = [await member(c, sink, e, n) for e, n in zip(emails, ("Rhea", "Ravi"))]
        b, bid, bh, baid = await member(c, sink, "t19subj@example.com", "Bilal")
        rev = (await c.get(ME, headers=b)).json()["profile_rev"]
        r = await c.patch(ME, headers=b, json={"expected_rev": rev, "fields": {
            "headline": {"value": "kept to myself", "audience": "owner"}}})
        assert r.status_code == 200, r.text
        caplog.clear()  # from here on: the report, triage and staff flows (sign-in set-up is not in scope)
        await _post(c, reps[0][0], bh, category="harassment", note="sends threats every night")
        await _post(c, reps[1][0], bh, category="intimate_imagery", note="shared my photo")
        await triage(d)
        m, mid, _, _ = await member(c, sink, "t19mod@example.com", "Mod")
        await make_staff(d, mid)
        claim = (await c.post(f"{S}/claims", headers=m)).json()["claim"]
        read = await c.get(f"{S}/cases/{claim['case_id']}", headers=m)
        g = read.json()["subject"]["fields"].get("avatar", {})
        media = await c.get(f"/api/v1/storage/media/{baid}", headers={**m, "x-read-grant": g.get("read_grant", "")})
        direct = await read_grant(c, m, baid)  # the staff grant is bound to the claim, not to the member
        await c.delete(f"{S}/claims/{claim['case_id']}", headers=m)
        after = await c.get(f"{S}/cases/{claim['case_id']}", headers=m)
        direct_after = await read_grant(c, m, baid)
        again = (await c.post(f"{S}/claims", headers=m)).json()["claim"]
        await d[cases.CASES].update_one({"_id": again["case_id"]}, {"$set": {"open": False}})  # closed (P3a-2)
        closed = await c.get(f"{S}/cases/{again['case_id']}", headers=m)
        assert closed.status_code == 404  # a closed case is not readable, even by its claimant
        events = [e async for e in d.events_outbox.find({"type": "moderation.report_received"})]
        return reps, bid, claim, read, media, direct, after, direct_after, events
    reps, bid, claim, read, media, direct, after, direct_after, events = run(go)
    body = read.json()
    assert read.status_code == 200 and body["severity"] == "S0" and body["categories"] == {"harassment": 1,
                                                                                          "intimate_imagery": 1}
    assert body["notes"] == [] and body["note_count"] == 2  # T20 P1 (REQ-161): the text is behind the evidence read
    assert "sends threats every night" not in read.text and "shared my photo" not in read.text
    assert len(body["dues"]) == 2 and body["rev"] == 2 and body["state"] == "open"
    f = body["subject"]["fields"]
    assert f.get("display_name") == "Bilal" and "headline" not in f and f["avatar"]["read_grant"]  # no Owner-only
    assert media.status_code == 200 and direct.status_code == 201 and after.status_code == 404
    assert direct_after.status_code == 404  # released: the staff-bound read grant is gone too
    assert db.safety_access.count_documents({"case_id": claim["case_id"]}) == 1
    assert set(db.safety_access.find_one({})) == {"_id", "staff", "case_id", "at", "read"}  # T20 P1: read: case
    # Q-4: scan every staff response, every event and every log line for any reporter ID, handle or email
    needles = [x for rep in reps for x in (rep[1], rep[2])] + emails + [e.split("@")[0] for e in emails]
    hay = {"responses": read.text + json.dumps(claim, default=str) + after.text,
           "events": json.dumps(events, default=str), "logs": "\n".join(r.getMessage() for r in caplog.records)}
    found = {k: sum(len(re.findall(re.escape(n), v)) for n in needles) for k, v in hay.items()}
    hits = [r.getMessage()[:160] for r in caplog.records if any(n in r.getMessage() for n in needles)]
    assert sum(found.values()) == 0, (found, hits[:5])
    _measure("Q-4", {"needles": len(needles), "found": found, "must": 0, "log_lines": len(caplog.records)})


def test_oldest_age_counts_from_the_earliest_report_received_at(st):
    db, sink, fake = st
    now = cases.clock()
    db[cases.CASES].insert_one({"_id": "case_old", "subject": "acc_o", "open": True, "severity": "S2",
                                "due_at": now + timedelta(hours=1), "rev": 1, "report_count": 1, "links": {},
                                "created_at": now - timedelta(minutes=1), "first_received_at": now - timedelta(hours=5)})

    async def go(c):
        return await cases.queues(identity_routes.db(), now)
    q = run(lambda c: go(c))
    assert q["S2"]["oldest_age_s"] == 5 * 3600 and q["S2"]["due_within_1h"] == 1


def test_policy_staff_visible_is_beyond_owner_only():
    """The shared-contract change (REQ-141): a pure helper inside `policy`; Owner-only is never staff-visible."""
    from modules import policy
    scopes = {"owner": policy.OwnerScope(), "recipients": policy.RecipientsScope(("l1",)),
              "campus": policy.CampusScope(), "tribe": policy.TribeScope(), "public": policy.PublicScope()}
    got = {k: policy.staff_visible(policy.FieldAudience(v)) for k, v in scopes.items()}
    assert got == {"owner": False, "recipients": True, "campus": True, "tribe": True, "public": True}
