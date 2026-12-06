"""Tribe 21 P2 (CS-140, REQ-194, REQ-195; JRN-133; Q-5) and the D-100 carries: the one publication entitlement
gate, the rolling 24 h signal window, and the report-limit and rejected-upload signals driven end to end.
Synthetic accounts only. One event loop and one Mongo client per test."""
import json
import statistics
from datetime import UTC, datetime, timedelta
from pathlib import Path

from modules import trust
from modules.identity import routes as identity_routes
from modules.platform_api import budgets
from modules.profile import store as pstore
from modules.safety import actions, cases
from modules.safety import store as sstore
from tests.test_t19_p1a_reports import _post
from tests.test_t19_p3a1_staff import (  # noqa: F401
    S,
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
from tests.test_t19_p3a2_actions import act, fake_case, prev_of, world
from tests.test_t20_p2a21_appeals import LANES_A
from tests.test_t21_p1_trust import AV, ME, UP, restrict, run

MEASURE = Path("/app/docs/evidence/tribe/phase-021/P2/measure.json")


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


async def _me(c, auth):
    j = (await c.get(ME, headers=auth)).json()
    return {"rev": j["profile_rev"], "headline": j["fields"]["headline"], "avatar": j["fields"].get("avatar")}


async def _widen(c, auth, rev, audience="campus"):
    return await c.patch(ME, headers=auth, json={"expected_rev": rev, "fields": {"headline": {"value": "hi",
                                                                                                "audience": audience}}})


# ---------------------------------------------------------------- JRN-133
def test_jrn133_old_client_restricted_hidden_and_closing_each_least_privilege_or_403(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        o, oid, _, _ = await member(c, sink, "t21p2o@example.com", "Olga")  # old client + positive controls
        r, rid, _, _ = await member(c, sink, "t21p2r@example.com", "Raj")
        h, hid, _, _ = await member(c, sink, "t21p2h@example.com", "Hana")
        k, kid, _, _ = await member(c, sink, "t21p2k@example.com", "Kai")
        m, mid, _, _ = await member(c, sink, "t21p2m@example.com", "Mod")
        world(oid, rid, hid, kid, mid)
        await make_staff(d, mid, role="moderator", lanes=LANES_A)
        out = {}
        # 1. an old client: no audience fields -> each field keeps its own audience (never wider)
        b = await _me(c, o)
        old = await c.patch(ME, headers=o, json={"expected_rev": b["rev"], "fields": {"headline": {"value": "old"}}})
        a = await _me(c, o)
        ctl = await _widen(c, o, a["rev"])  # positive control: a new client's widening is allowed
        out["old_client"] = {"status": old.status_code, "audience_before": b["headline"]["audience"],
                             "audience_after": a["headline"]["audience"], "value_after": a["headline"]["value"],
                             "control_widen": [ctl.status_code, (await _me(c, o))["headline"]["audience"]]}
        # 2. a restricted member widens an audience
        rr = await restrict(c, m, await fake_case(d, rid, mid), rid, ["profile.edit"])
        b = await _me(c, r)
        w = await _widen(c, r, b["rev"])
        a = await _me(c, r)
        out["restricted"] = {"restrict": rr.status_code, "status": w.status_code, "code": w.json().get("code"),
                             "reason": w.json().get("reason"), "capability": w.json().get("capability"),
                             "has_until": bool(w.json().get("until")), "unchanged": a == b}
        # 3. a hidden member publishes an avatar
        hh = await act(c, m, await fake_case(d, hid, mid), "hide_profile", 1, await prev_of(hid))
        b = await _me(c, h)
        pub = await c.post(AV, headers=h, json={"upload_id": "upl_none", "profile_rev": b["rev"]})
        a = await _me(c, h)
        out["hidden"] = {"hide": hh.status_code, "status": pub.status_code, "code": pub.json().get("code"),
                         "reason": pub.json().get("reason"), "unchanged": a == b, "had_avatar": bool(b["avatar"])}
        # 4. a closing member (a pending deletion row: test fixture) publishes
        b = await _me(c, k)
        await d["identity_deletions"].insert_one({"_id": kid, "state": "pending", "requested_at": trust.clock()})
        kw = await _widen(c, k, b["rev"])
        ka = await c.post(AV, headers=k, json={"upload_id": "upl_none", "profile_rev": b["rev"]})
        await d["identity_deletions"].delete_one({"_id": kid})
        a = await _me(c, k)
        ctl = await _widen(c, k, a["rev"])  # positive control: the same member once not closing
        out["closing"] = {"widen": [kw.status_code, kw.json().get("code"), kw.json().get("reason")],
                          "avatar": [ka.status_code, ka.json().get("code"), ka.json().get("reason")],
                          "unchanged": a == b, "control_widen": ctl.status_code}
        out["reasons_fixed"] = list(trust.REASONS)
        return out

    out = run(go)
    _measure("jrn133", out)
    oc = out["old_client"]
    assert oc["status"] == 200 and oc["audience_after"] == oc["audience_before"] and oc["value_after"] == "old"
    assert oc["control_widen"] == [200, "campus"] and oc["audience_before"] != "campus"
    rs = out["restricted"]
    assert rs["restrict"] == 200 and rs["status"] == 403 and rs["code"] == "publication_not_allowed"
    assert rs["reason"] == "restricted" and rs["capability"] == "profile.edit" and rs["has_until"] and rs["unchanged"]
    hd = out["hidden"]
    assert hd["hide"] == 200 and [hd["status"], hd["code"], hd["reason"]] == [403, "publication_not_allowed",
                                                                              "moderation_hidden"]
    assert hd["unchanged"] and hd["had_avatar"]
    cl = out["closing"]
    assert cl["widen"] == [403, "publication_not_allowed", "identity_closing"] == cl["avatar"]
    assert cl["unchanged"] and cl["control_widen"] == 200


# ---------------------------------------------------------------- cold, warm, page boundary; Q-5
def test_entitlement_probe_cold_warm_page_boundary_zero_wrong_allows_and_q5(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        acc = {}
        for name in ("ok", "restricted", "hidden", "closing", "boundary"):
            _, acc[name], _, _ = await member(c, sink, f"t21p2p-{name}@example.com", name.title())
        u, uid, _, _ = await member(c, sink, "t21p2q5@example.com", "Una")
        world(*acc.values(), uid)
        now = trust.clock()
        row = {"duration": "24h", "until": now + timedelta(hours=24), "reason_code": "harassment", "case_id": "c",
               "by": "s", "at": now, "lifted_at": None}
        await d[trust.RESTRICTIONS].insert_one({"_id": "dec_p2_r", "account": acc["restricted"],
                                                "capabilities": ["profile.edit"], **row})
        # page boundary: 150 rows for another capability come first; the one that matters is the 151st
        await d[trust.RESTRICTIONS].insert_many([{"_id": f"dec_p2_b{i:03d}", "account": acc["boundary"],
                                                  "capabilities": ["relationships.block_mute"], **row}
                                                 for i in range(150)])
        await d[trust.RESTRICTIONS].insert_one({"_id": "dec_p2_bzzz", "account": acc["boundary"],
                                                "capabilities": ["profile.avatar", "profile.edit"], **row})
        await d[actions.HIDDEN].insert_one({"_id": acc["hidden"], "decision": "dec_x", "at": now})
        await d["identity_deletions"].insert_one({"_id": acc["closing"], "state": "pending", "requested_at": now})
        # restricted on profile.edit only: its avatar publish stays allowed (below)
        want = {"ok": "allowed", "restricted": "restricted", "hidden": "moderation_hidden",
                "closing": "identity_closing", "boundary": "restricted"}
        aud = [trust.Audience(pstore.OFFERED["campus"], False, pstore.SELECTABLE)]
        probes = {"cold": 1, "warm": 50, "page_boundary": 1}
        res = {}
        for phase, n in probes.items():
            wrong_allow = wrong_deny = total = 0
            for _ in range(n):
                for name, a in acc.items():
                    for action in ("profile.audience", "profile.avatar.publish"):
                        e = await trust.entitlement(a, action, aud if action == "profile.audience" else None, 0)
                        total += 1
                        exp = "allowed" if (name, action) == ("restricted", "profile.avatar.publish") else want[name]
                        if e["allow"] and exp != "allowed":
                            wrong_allow += 1
                        elif not e["allow"] and e["reason"] != exp:
                            wrong_deny += 1
            res[phase] = {"probes": total, "wrong_allows": wrong_allow, "wrong_denies": wrong_deny}
        res["fail_closed"] = {"unknown_action": await trust.entitlement(acc["ok"], "post.create", None, 0),
                              "no_rev": await trust.entitlement(acc["ok"], "profile.audience", None, None),
                              "bad_audience": await trust.entitlement(acc["ok"], "profile.audience", [object()], 0)}
        # Q-5: what the gate (entitlement + check) adds to a real write: 200 warm audience PATCHes
        trust.meter(True)
        for i in range(200):
            budgets.reset()
            rev = (await c.get(ME, headers=u)).json()["profile_rev"]
            await _widen(c, u, rev, "campus" if i % 2 else "owner")
        ms = sorted(t * 1000 for t in trust.E_TIMINGS)
        trust.meter(False)
        res["q5"] = {"writes": len(ms), "p95_ms": round(ms[int(len(ms) * 0.95) - 1], 3),
                     "median_ms": round(statistics.median(ms), 3)}
        return res

    out = run(go)
    _measure("probe_q5", out)
    for phase in ("cold", "warm", "page_boundary"):
        assert out[phase]["wrong_allows"] == 0 and out[phase]["wrong_denies"] == 0, (phase, out[phase])
    assert out["warm"]["probes"] == 500
    fc = out["fail_closed"]
    assert fc["unknown_action"]["reason"] == "action_unknown" and fc["no_rev"]["reason"] == "revision_missing"
    assert fc["bad_audience"] == {"allow": False, "reason": "error"}
    assert out["q5"]["writes"] == 200 and out["q5"]["p95_ms"] < 20


# ---------------------------------------------------------------- D-100 carry: rolling 24 h across UTC midnight
def test_d100_block_signal_window_is_rolling_24h_across_utc_midnight(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        _, aid, _, _ = await member(c, sink, "t21p2w1@example.com", "Ana")
        _, bid, _, _ = await member(c, sink, "t21p2w2@example.com", "Ben")
        eve = datetime(2026, 12, 6, 23, 0, tzinfo=UTC)
        for i in range(15):  # 15 before midnight, 10 after: one rolling day, two calendar days
            await trust.signal("blocks_received", aid, now=eve + timedelta(minutes=i))
        for i in range(10):
            await trust.signal("blocks_received", aid, now=eve + timedelta(hours=1, minutes=30 + i))
        for i in range(20):  # control: 20 then 5 more 25 h later -> never 21 in any 24 h
            await trust.signal("blocks_received", bid, now=eve + timedelta(minutes=i))
        for i in range(5):
            await trust.signal("blocks_received", bid, now=eve + timedelta(hours=25, minutes=i))
        ra = await d[trust.SIGNALS].find({"account": aid}).to_list(None)
        rb = await d[trust.SIGNALS].find({"account": bid}).to_list(None)
        return {"a_rows": len(ra), "a_count": ra[0]["count"],
                "a_cases": await d[cases.CASES].count_documents({"kind": "signal", "subject": aid}),
                "b_rows": len(rb), "b_count": rb[0]["count"],
                "b_cases": await d[cases.CASES].count_documents({"kind": "signal", "subject": bid}),
                "calendar_days_a": sorted({h.strftime("%Y-%m-%d") for h in ra[0]["hits"]}),
                "collections": sorted(set(await d.list_collection_names()) & {trust.SIGNALS, cases.CASES})}

    out = run(go)
    _measure("carry_rolling_window", out)
    assert out["a_rows"] == 1 and out["a_count"] == 25 and out["a_cases"] == 1
    assert out["calendar_days_a"] == ["2026-12-06", "2026-12-07"]
    assert out["b_rows"] == 1 and out["b_count"] == 5 and out["b_cases"] == 0
    assert out["collections"] == ["safety_cases", "trust_abuse_signals"]


# ---------------------------------------------------------------- D-100 carry: report-limit and rejected uploads
def test_d100_report_limit_and_rejected_upload_signals_end_to_end(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        rep, rid, _, _ = await member(c, sink, "t21p2l1@example.com", "Rita")
        _, _, xh, _ = await member(c, sink, "t21p2l2@example.com", "Xena")
        up, uid, _, _ = await member(c, sink, "t21p2u1@example.com", "Uma")
        world(rid, uid)
        now = trust.clock()  # the reporter already filed 20 this hour (test fixture rows on the real collection)
        await d[sstore.REPORTS].insert_many([{"_id": f"rpt_p2_{i}", "reporter": rid, "received_at": now}
                                             for i in range(sstore.HOUR_LIMIT)])
        limited = []
        for _ in range(3):
            budgets.reset()
            limited.append((await _post(c, rep, xh)).status_code)
        bad = []
        for _ in range(5):
            budgets.reset()
            bad.append((await c.post(UP, headers=up, json={"purpose": "avatar", "content_type": "application/x-msdownload",
                                                          "size": 1000})).status_code)
        ok_up = (await c.post(UP, headers=up, json={"purpose": "avatar", "content_type": "image/jpeg",
                                                    "size": 1000})).status_code  # control: a valid upload, no signal
        out = {"report_statuses": limited, "upload_statuses": bad, "control_upload": ok_up}
        for kind, acc in (("report_limit", rid), ("upload_rejected", uid)):
            rows = await d[trust.SIGNALS].find({"account": acc}).to_list(None)
            out[kind] = {"rows": len(rows), "kind": [r["kind"] for r in rows], "count": [r["count"] for r in rows],
                         "s2_cases": await d[cases.CASES].count_documents({"kind": "signal", "subject": acc,
                                                                           "severity": "S2", "open": True}),
                         "restrictions": await d[trust.RESTRICTIONS].count_documents({"account": acc}),
                         "check": await trust.check(acc, "profile.edit")}
        out["collections"] = sorted(set(await d.list_collection_names()) &
                                    {trust.SIGNALS, cases.CASES, sstore.REPORTS, trust.RESTRICTIONS})
        return out

    out = run(go)
    _measure("carry_signals_e2e", out)
    assert out["report_statuses"] == [429, 429, 429] and out["upload_statuses"] == [415] * 5  # type_not_allowed
    assert out["control_upload"] == 201
    for kind, level in (("report_limit", 3), ("upload_rejected", 5)):
        assert out[kind] == {"rows": 1, "kind": [kind], "count": [level], "s2_cases": 1, "restrictions": 0,
                             "check": None}, (kind, out[kind])
    assert "trust_abuse_signals" in out["collections"] and "safety_cases" in out["collections"]


# ---------------------------------------------------------------- D-101 carry 2: closing through the real deletion flow
def test_d101_jrn133_closing_through_the_real_deletion_request(st):  # noqa: F811
    import asyncio  # noqa: PLC0415

    import httpx  # noqa: PLC0415
    from fastapi.exceptions import RequestValidationError  # noqa: PLC0415

    from modules.identity import deletion_routes  # noqa: PLC0415
    from modules.identity.tests.support import H  # noqa: PLC0415
    from modules.identity.tests.support import app as id_app  # noqa: PLC0415
    from modules.platform_api.budgets import BudgetMiddleware  # noqa: PLC0415
    from modules.platform_api.idempotency import IdempotencyMiddleware  # noqa: PLC0415
    from modules.platform_api.problems import validation_problem  # noqa: PLC0415
    from modules.platform_storage import routes as storage_routes  # noqa: PLC0415
    from modules.profile import routes as profile_routes  # noqa: PLC0415
    from tests.test_t18_p3a_deletion import DEL, code_from  # noqa: PLC0415
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        k, kid, _, _ = await member(c, sink, "t21p2dk@example.com", "Kai")
        world(kid)
        b = await _me(c, k)
        sent = await c.post(f"{DEL}/code", headers=k)
        req = await c.post(DEL, headers=k, json={"code": code_from(sink[-1])})
        row = await d["identity_deletions"].find_one({"_id": kid}, {"state": 1})
        kw = await _widen(c, k, b["rev"])
        ka = await c.post(AV, headers=k, json={"upload_id": "upl_none", "profile_rev": b["rev"]})
        a = await _me(c, k)
        return {"code_sent": sent.status_code, "request": req.status_code, "deletion_state": (row or {}).get("state"),
                "widen": [kw.status_code, kw.json().get("code"), kw.json().get("reason")],
                "avatar": [ka.status_code, ka.json().get("code"), ka.json().get("reason")], "unchanged": a == b}

    async def main():
        budgets.reset()
        a = id_app()
        for r in (profile_routes.router, storage_routes.router, deletion_routes.router):
            a.include_router(r)
        a.add_exception_handler(RequestValidationError, validation_problem)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=BudgetMiddleware(IdempotencyMiddleware(a))),
                                     base_url="http://t", headers=H, timeout=120) as c:
            return await go(c)

    out = asyncio.run(main())
    _measure("d101_closing_real_flow", out)
    assert out["code_sent"] in (200, 202) and out["request"] in (200, 202) and out["deletion_state"] == "pending"
    assert out["widen"] == [403, "publication_not_allowed", "identity_closing"] == out["avatar"]
    assert out["unchanged"]
