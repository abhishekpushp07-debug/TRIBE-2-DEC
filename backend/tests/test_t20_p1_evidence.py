"""Tribe 20 P1 · CS-136: reviewer case evidence (REQ-160-REQ-165; JRN-115-JRN-117; Q-2, Q-3; D-86).
One event loop and one Mongo client per test (the app's own clients through `run`)."""
import json
from datetime import timedelta
from pathlib import Path

from modules.identity import routes as identity_routes
from modules.platform_api import budgets
from modules.platform_storage import uploads
from modules.safety import access, cases, ops as safety_ops, policy
from tests.test_t16_p2_reads import grant as read_grant
from tests.test_t19_p1a_reports import _post
from tests.test_t19_p3a1_staff import (S, bl, bulk, de, ident, make_staff, member, prof, rd, run, st, stor,  # noqa: F401
                                       triage, av)
from tests.test_t19_p3a2_actions import act, fake_case, prev_of, world

MEASURE = Path("/app/docs/evidence/tribe/phase-020/P1/measure.json")
NOTE = "reporter note: repeated abusive messages"
N = 200


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


# ---------------------------------------------------------------- REQ-160 · the pure decision
def test_decide_is_pure_and_refuses_on_every_axis():
    now = cases.clock()
    live = {"by": "acc_s", "fence": 1, "until": now + timedelta(minutes=5)}
    case = {"_id": "case_x", "open": True, "claim": live, "locality": {"campus": "c1", "tribe": "t1"}}
    mod = {"_id": "acc_s", "role": "moderator", "scope": "platform"}
    assert access.decide(mod, case, "review", now)
    assert access.decide({**mod, "scope": "campus:c1"}, case, "review", now)
    assert access.decide({**mod, "scope": "tribe:t1"}, case, "review", now)
    refused = [
        (None, case, "review"), (mod, None, "review"), ({**mod, "role": "member"}, case, "review"),
        (mod, case, "bogus"), (mod, case, "appeal_review"), (mod, case, "legal"),
        ({**mod, "role": "lead"}, case, "legal"),  # lead without the capability
        ({**mod, "role": "lead", "capabilities": ["legal"], "_id": "acc_o"}, case, "legal"),  # capability, no claim
        (mod, {**case, "open": False}, "review"), (mod, {**case, "claim": None}, "review"),
        (mod, {**case, "claim": {**live, "by": "acc_o"}}, "review"),
        (mod, {**case, "claim": {**live, "until": now}}, "review"),
        ({**mod, "scope": "campus:c2"}, case, "review"), ({**mod, "scope": "tribe:t2"}, case, "review"),
        ({**mod, "scope": "campus:"}, case, "review"), ({**mod, "scope": "campus"}, case, "review"),
        ({**mod, "scope": "campus:c1"}, {**case, "locality": None}, "review"),
        (mod, {**case, "kind": "appeal"}, "review"),
    ]
    assert [access.decide(s, c, p, now) for s, c, p in refused] == [False] * len(refused)
    lead_legal = {**mod, "role": "lead", "capabilities": ["legal"]}
    assert access.decide(lead_legal, case, "legal", now)  # representable now; used in P3
    assert access.decide(mod, {**case, "kind": "appeal"}, "appeal_review", now)


# ---------------------------------------------------------------- JRN-115/116 · Q-2 · Q-3
def test_jrn115_116_note_count_audited_evidence_and_q2_q3_probes(st):
    db, sink, fake = st

    async def go(c):
        d = identity_routes.db()
        r, rid, rh, _ = await member(c, sink, "t20p1r@example.com", "Rita")
        b, bid, bh, _ = await member(c, sink, "t20p1b@example.com", "Bilal")
        m, mid, _, _ = await member(c, sink, "t20p1m@example.com", "Mod")
        o, oid, _, _ = await member(c, sink, "t20p1o@example.com", "Omar")
        k, kid, _, _ = await member(c, sink, "t20p1k@example.com", "Kiran")
        z, zid, _, _ = await member(c, sink, "t20p1z@example.com", "Zoya")
        world(rid, bid, mid, oid, kid, zid)
        await make_staff(d, mid)
        await make_staff(d, oid)
        await _post(c, r, bh, category="harassment", note=NOTE)
        await _post(c, b, rh, category="spam", note="")  # another case, no note
        await triage(d)
        cid = (await d[cases.CASES].find_one({"subject": bid}))["_id"]
        await d[cases.CASES].update_one({"_id": cid}, {"$set": {"locality": {"campus": "c_south"}}})
        cl = (await c.post(f"{S}/claims", headers=m)).json()["claim"]
        while cl["case_id"] != cid:  # the S2 harassment case, not the S3 spam one
            await c.delete(f"{S}/claims/{cl['case_id']}", headers=m)
            await d[cases.CASES].update_one({"_id": cl["case_id"]}, {"$set": {"open": False, "state": "test_reset"}})
            cl = (await c.post(f"{S}/claims", headers=m)).json()["claim"]
        case_read = await c.get(f"{S}/cases/{cid}", headers=m)
        ev = await c.post(f"{S}/cases/{cid}/evidence", headers=m, json={"purpose": "review"})
        rows_after_one = [x async for x in d["safety_access"].find({"case_id": cid}, {"_id": 0})]
        # a campus-scoped fixture grant (Tribe 23 brings real campuses): its own campus works, another does not
        await d["safety_staff"].insert_one({"_id": kid, "role": "moderator", "lanes": list(policy.QUEUES),
                                            "scope": "campus:c_north", "granted_at": cases.clock(), "rev": 1})
        own = await fake_case(d, zid, kid)
        await d[cases.CASES].update_one({"_id": own}, {"$set": {"locality": {"campus": "c_north"}}})
        own_ok = await c.get(f"{S}/cases/{own}", headers=k)
        await d[cases.CASES].update_one({"_id": own}, {"$set": {"open": False, "state": "test_reset"}})
        other = await fake_case(d, zid, kid)
        await d[cases.CASES].update_one({"_id": other}, {"$set": {"locality": {"campus": "c_south"}}})

        canon = {}

        async def probe(auth, case_id, i, purpose="review", only_evidence=False):
            budgets.reset()  # Q-2 meters privacy, not the per-actor rate budget (T11), which would answer 429 first
            if i % 2 and not only_evidence:  # half on the case read, half on the evidence read
                path, resp = f"{S}/cases/{case_id}", await c.get(f"{S}/cases/{case_id}", headers=auth)
            else:
                path = f"{S}/cases/{case_id}/evidence"
                resp = await c.post(path, headers=auth, json={"purpose": purpose})
            if path not in canon:  # the canonical 404 for this exact path: a signed-out caller
                canon[path] = (await (c.get(path) if path.endswith(case_id) else c.post(path, json={"purpose": purpose}))).content
            return resp.status_code == 404 and resp.content == canon[path], NOTE in resp.text or "note_count" in resp.text

        out = {}
        for name, auth, case_id, purposes in (
                ("wrong_scope", k, other, ["review"]), ("unclaimed", o, cid, ["review"]),
                ("wrong_purpose", m, cid, ["appeal_review", "legal", "bogus", "REVIEW"])):
            res = [await probe(auth, case_id, i, purposes[i % len(purposes)], only_evidence=name == "wrong_purpose")
                   for i in range(N)]
            out[name] = {"probes": N, "canonical_404": sum(a for a, _ in res), "content": sum(b for _, b in res)}
        # revoked with a cached answer: the claimant read once (above), then the grant goes
        budgets.reset()
        cached_r = await c.get(f"{S}/cases/{cid}", headers=m)
        assert cached_r.status_code == 200, (cached_r.status_code, cached_r.text[:200])
        cached = cached_r.json()
        await safety_ops.run(d, "staff", "tests", "t20 p1 revoke check", sub="revoke", account=mid)
        res = [await probe(m, cached["case_id"], i) for i in range(N)]
        out["revoked_with_cached"] = {"probes": N, "canonical_404": sum(a for a, _ in res), "content": sum(b for _, b in res)}
        evidence_rows = await d["safety_access"].count_documents({"read": "evidence"})
        return case_read, ev, rows_after_one, own_ok, out, evidence_rows, cid, (rid, rh)
    case_read, ev, rows_after_one, own_ok, out, evidence_rows, cid, reporter = run(go)
    # JRN-115: the count, never the text, then the audited evidence read
    j = case_read.json()
    assert case_read.status_code == 200 and j["note_count"] == 1 and j["notes"] == [] and NOTE not in case_read.text
    assert ev.status_code == 200 and [n["note"] for n in ev.json()["notes"]] == [NOTE]
    assert ev.json()["purpose"] == "review" and ev.json()["kinds"] == ["reporter_notes"]
    assert not any(x in ev.text for x in reporter)  # no reporter identity
    reads = sorted(x.get("read") for x in rows_after_one)
    assert reads == ["case", "evidence"]
    erow = next(x for x in rows_after_one if x.get("read") == "evidence")
    assert set(erow) == {"staff", "case_id", "at", "read", "purpose", "kinds"} and erow["kinds"] == ["reporter_notes"]
    assert own_ok.status_code == 200  # the scope fixture matches its own campus
    # JRN-116 · Q-2: every probe the canonical 404 with identical bytes, and 0 content
    for name, v in out.items():
        assert v == {"probes": N, "canonical_404": N, "content": 0}, (name, v)
    # Q-3: one evidence response (200) in this test, one evidence access row
    assert evidence_rows == 1
    _measure("Q-2", {**out, "must": 0})
    _measure("Q-3", {"evidence_reads_200": 1, "evidence_access_rows": evidence_rows, "without_row": 1 - evidence_rows,
                     "must": 0})


# ---------------------------------------------------------------- JRN-117 · snapshot and case_evidence hold
def test_jrn117_restrictive_actions_keep_a_snapshot_and_a_case_evidence_hold(st):
    db, sink, fake = st

    async def go(c):
        d = identity_routes.db()
        b, bid, bh, baid = await member(c, sink, "t20p1h@example.com", "Hema")
        f, fid, fh, faid = await member(c, sink, "t20p1f@example.com", "Farid")
        m, mid, _, _ = await member(c, sink, "t20p1n@example.com", "Neel")
        ld, lid, _, _ = await member(c, sink, "t20p1l@example.com", "Lata")
        world(bid, fid, mid, lid)
        await make_staff(d, mid)
        await make_staff(d, lid, role="lead")
        await c.patch("/api/v1/profile/me", headers=b, json={"expected_rev": await prev_of(bid),
                                                            "fields": {"headline": {"value": "hi", "audience": "campus"}}})
        hide_case = await fake_case(d, bid, mid)
        hide = await act(c, m, hide_case, "hide_profile", 1, await prev_of(bid), code="impersonation")
        clear_case = await fake_case(d, fid, mid)
        clear = await act(c, m, clear_case, "clear_fields", 1, await prev_of(fid), fields=["headline"])
        hold_docs = [h async for h in uploads.db()["storage_holds"].find({"reason": "case_evidence"})]
        audit = await uploads.db()["storage_audit"].count_documents({"kind": "hold_placed", "reason": "case_evidence"})
        owner_grant = await read_grant(c, b, baid)  # P1-R1: a retain hold leaves reads to normal policy
        decisions = {x["action"]: x async for x in d["safety_decisions"].find({"case_id": {"$in": [hide_case, clear_case]}})}
        restore_case = await fake_case(d, bid, lid)
        restore = await act(c, ld, restore_case, "unhide_profile", 1, await prev_of(bid), code="no_violation")
        released = await uploads.db()["storage_holds"].find_one({"_id": decisions["hide_profile"]["hold_id"]})
        owner_after = await read_grant(c, b, baid)
        return hide, clear, hold_docs, audit, owner_grant, decisions, (bid, baid, fid, faid), (restore, released, owner_after)
    hide, clear, hold_docs, audit, owner_grant, decisions, (bid, baid, fid, faid), after = run(go)
    restore, released, owner_after = after
    assert restore.status_code == 200, restore.text  # a retain hold restricts nothing
    assert released["released_at"] is None and owner_after.status_code == 201  # P1-R1: the hold stays, reads go on
    assert hide.status_code == 200 and clear.status_code == 200, (hide.text, clear.text)
    D = decisions["hide_profile"]
    ev = D["evidence"]
    assert ev["avatar"] == {"asset_id": baid, "profile_rev": D["profile_rev_before"]} and ev["reason_code"] == "impersonation"
    assert "avatar" not in ev["fields"] and ev["fields"].get("headline") == "hi"
    assert len(hold_docs) == 1 and D["hold_id"] == hold_docs[0]["_id"] == "hold_ev_" + D["_id"]
    h = hold_docs[0]
    assert (h["kind"], h["scope"], h["target"], h["reason"], h["operator"]) == (
        "retain", "asset", baid, "case_evidence", f"safety:{D['_id']}")
    at = cases.providers_utc(D["at"]) if hasattr(cases, "providers_utc") else D["at"]
    assert abs((h["until"] - D["at"]) - timedelta(days=44)) < timedelta(seconds=1), (h["until"], at)
    assert audit == 1 and owner_grant.status_code == 201  # P1-R1: the owner sees their own photo while hidden
    C = decisions["clear_fields"]  # a snapshot, but the avatar stays readable: no hold
    assert C["evidence"]["avatar"]["asset_id"] == faid and "hold_id" not in C
    _measure("JRN-117", {"hold_until_minus_decision_days": 44, "holds": len(hold_docs), "hold_kind": "retain",
                         "owner_read_while_held": owner_grant.status_code, "hold_after_restore": "kept"})


# ---------------------------------------------------------------- P1-R1 · a crash between placing and recording
def test_crash_between_placing_and_recording_the_hold_leaves_exactly_one(st):
    db, sink, fake = st

    async def go(c):
        from modules.safety import actions
        d = identity_routes.db()
        b, bid, bh, baid = await member(c, sink, "t20r1h@example.com", "Hari")
        m, mid, _, _ = await member(c, sink, "t20r1n@example.com", "Nina")
        world(bid, mid)
        await make_staff(d, mid)
        cid = await fake_case(d, bid, mid)
        hide = await act(c, m, cid, "hide_profile", 1, await prev_of(bid), code="impersonation")
        D = await d["safety_decisions"].find_one({"case_id": cid})
        # the crash: the hold went in, its ID never reached the decision; then the reconciler runs the step again
        await d["safety_decisions"].update_one({"_id": D["_id"]}, {"$unset": {"hold_id": ""}})
        await actions._evidence_hold(d, {**D, "hold_id": None})
        await actions._evidence_hold(d, {**D, "hold_id": None})
        holds = await uploads.db()["storage_holds"].count_documents({"target": baid})
        audits = await uploads.db()["storage_audit"].count_documents({"kind": "hold_placed", "hold": "hold_ev_" + D["_id"]})
        return hide, holds, audits, (await d["safety_decisions"].find_one({"_id": D["_id"]}))["hold_id"], D["_id"]
    hide, holds, audits, recorded, did = run(go)
    assert hide.status_code == 200 and holds == 1 and audits == 1 and recorded == "hold_ev_" + did
