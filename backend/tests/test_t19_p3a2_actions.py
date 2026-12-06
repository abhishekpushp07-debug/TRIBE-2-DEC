"""Tribe 19 P3a-2 · CS-135: moderation actions (REQ-137, REQ-142-REQ-147; JRN-105-JRN-108; Q-4, Q-7, Q-8; D-76).
One event loop and one Mongo client per test."""
import asyncio
import itertools
import json
import logging
import time
from pathlib import Path

from modules.identity import routes as identity_routes
from modules.platform_api import budgets
from modules.platform_storage import disposition, uploads
from modules.policy import providers
from modules.profile import store as profiles
from modules.safety import actions, cases
from tests.test_t16_p2_reads import fetch, grant as read_grant
from tests.test_t17_p1_policy_profile import ME
from tests.test_t18_p1_blocks import campus_world
from tests.test_t19_p1a_reports import _post
from tests.test_t19_p3a1_staff import (S, bl, bulk, de, ident, make_staff, member, prof, rd, run, st, stor,  # noqa: F401
                                       triage, av)

MEASURE = Path("/app/docs/evidence/tribe/phase-019/P3a-2/measure.json")
CARD = "/api/v1/profiles/{}/card"
_n = itertools.count()
NOTE = "staff-only note: pattern of abuse"


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


def _key():
    return {"Idempotency-Key": f"act-{next(_n)}-{time.time_ns()}"}


def world(*accs):
    campus_world(*accs)
    providers.current().moderation = actions.Moderation()  # the real moderation fact, as `actions.install` sets


async def act(c, auth, cid, action, rev, prev, key=None, **kw):
    return await c.post(f"{S}/cases/{cid}/actions", headers={**auth, **(key or _key())},
                        json={"action": action, "reason_code": kw.pop("code", "harassment"), "expected_rev": rev,
                              "expected_profile_rev": prev, **kw})


async def prev_of(sub):
    return (await profiles.get(profiles.db(), sub))["profile_rev"]


async def fake_case(d, sub, staff_id, rev=1):
    now = cases.clock()
    cid = f"case_t{next(_n):06d}"
    await d[cases.CASES].insert_one({"_id": cid, "subject": sub, "open": True, "state": "open", "severity": "S2",
                                     "due_at": now, "rev": rev, "report_count": 1, "links": {}, "created_at": now,
                                     "claim": {"by": staff_id, "fence": 1, "until": now + cases.timedelta(minutes=15)}})
    return cid


# ---------------------------------------------------------------- JRN-105 · hide, receipts Reviewed, restore refusal
def test_jrn105_lead_hides_cards_404_receipts_reviewed_log_event_and_restore_refused_while_closing(st, caplog):
    db, sink, fake = st
    caplog.set_level(logging.INFO)

    async def go(c):
        d = identity_routes.db()
        r, rid, rh, _ = await member(c, sink, "t19a2r@example.com", "Rhea")
        b, bid, bh, _ = await member(c, sink, "t19a2b@example.com", "Bilal")
        v, vid, _, _ = await member(c, sink, "t19a2v@example.com", "Vik")
        m, mid, _, _ = await member(c, sink, "t19a2m@example.com", "Mod")
        lead, lid, _, _ = await member(c, sink, "t19a2l@example.com", "Lead")
        world(rid, bid, vid, mid, lid)
        await make_staff(d, mid)
        await make_staff(d, lid, role="lead")
        await _post(c, r, bh, category="harassment", note="reporter note text")
        await triage(d)
        before = await c.get(CARD.format(bh), headers=v)
        cl = (await c.post(f"{S}/claims", headers=m)).json()["claim"]
        mod_unhide = await act(c, m, cl["case_id"], "unhide_profile", cl["rev"], await prev_of(bid))  # T20 H1: lead-only
        await c.delete(f"{S}/claims/{cl['case_id']}", headers=m)
        cl = (await c.post(f"{S}/claims", headers=lead)).json()["claim"]
        caplog.clear()
        k = _key()
        hide = await act(c, lead, cl["case_id"], "hide_profile", cl["rev"], await prev_of(bid), key=k, note=NOTE)
        replay = await act(c, lead, cl["case_id"], "hide_profile", cl["rev"], await prev_of(bid), key=k, note=NOTE)
        hidden = await c.get(CARD.format(bh), headers=v)
        unknown = await c.get(CARD.format("pf_" + "0" * 20), headers=v)
        own = await c.get(ME, headers=b)
        mine = (await c.get("/api/v1/reports/mine", headers=r)).json()["reports"]
        # a restore while the subject is under a T16 legal hold is refused; the claim is kept
        cid2 = await fake_case(d, bid, lid)
        await disposition.hold(uploads.db(), "owner", bid, "tests", "p3a-2 restore check")
        unhide = await act(c, lead, cid2, "unhide_profile", 1, await prev_of(bid))
        still = await d[cases.CASES].find_one({"_id": cid2})
        await triage(d)  # the relay moves the action event to the outbox
        events = [e async for e in d.events_outbox.find({"type": "moderation.action_applied"})]
        return (rid, rh, before, mod_unhide, hide, replay, hidden, unknown, own, mine, unhide, still, events, cl)
    rid, rh, before, mod_unhide, hide, replay, hidden, unknown, own, mine, unhide, still, events, cl = run(go)
    assert before.status_code == 200 and mod_unhide.status_code == 403 and mod_unhide.json()["code"] == "action_not_allowed"
    assert hide.status_code == 200 and hide.json()["state"] == "closed" and replay.json() == hide.json()
    assert hidden.status_code == 404 and hidden.json() == {**unknown.json(), "instance": hidden.json()["instance"]}
    assert own.status_code == 200 and mine[0]["state"] == "reviewed"
    assert unhide.status_code == 409 and unhide.json()["code"] == "restricted_by_policy"
    assert still["open"] and still["claim"]["by"] and still["rev"] == 1  # nothing applied, the claim kept
    rows = list(db.safety_decisions.find({"case_id": cl["case_id"]}))
    assert len(rows) == 1 and rows[0]["note"] == NOTE and rows[0]["reason_code"] == "harassment"
    assert len(events) == 1 and NOTE not in json.dumps(events, default=str) and events[0]["entity_id"] == cl["case_id"]
    logs = "\n".join(x.getMessage() for x in caplog.records)
    hay = hide.text + json.dumps(events, default=str) + logs
    found = {"reporter_ids": hay.count(rid) + hay.count(rh), "note_in_events_logs": (json.dumps(events, default=str)
                                                                                     + logs).count(NOTE)}
    assert sum(found.values()) == 0, found
    _measure("Q-4", {"found": found, "must": 0, "log_lines": len(caplog.records)})


# ---------------------------------------------------------------- JRN-106/107 · the other actions and refusals
def test_jrn106_107_remove_avatar_on_hold_clear_fields_escalate_dismiss_and_stale_revs(st):
    db, sink, fake = st

    async def go(c):
        d = identity_routes.db()
        b, bid, bh, baid = await member(c, sink, "t19a3b@example.com", "Bilal")
        v, vid, _, _ = await member(c, sink, "t19a3v@example.com", "Vik")
        m, mid, _, _ = await member(c, sink, "t19a3m@example.com", "Mod")
        world(bid, vid, mid)
        await make_staff(d, mid)
        g = (await read_grant(c, v, baid)).json()["read_grant"]
        await disposition.hold(uploads.db(), "asset", baid, "tests", "p3a-2 legal hold check")
        cid = await fake_case(d, bid, mid)
        stale = await act(c, m, cid, "dismiss", 0, await prev_of(bid))
        stale_p = await act(c, m, cid, "dismiss", 1, await prev_of(bid) - 1)
        kept = await d[cases.CASES].find_one({"_id": cid})
        rm = await act(c, m, cid, "remove_avatar", 1, await prev_of(bid), code="sexual_content")
        media = await fetch(c, v, baid, g)
        asset = await uploads.db()[uploads.ASSETS].find_one({"_id": baid}, {"state": 1})
        cid = await fake_case(d, bid, mid)
        clr = await act(c, m, cid, "clear_fields", 1, await prev_of(bid), fields=["display_name", "headline"])
        name = (await c.get(ME, headers=b)).json()["fields"]["display_name"]["value"]
        cid = await fake_case(d, bid, mid)
        esc = await act(c, m, cid, "escalate", 1, await prev_of(bid), code="needs_senior_review", lane="S0")
        esc_case = await d[cases.CASES].find_one({"_id": cid})
        dis = await act(c, m, cid, "dismiss", 2, await prev_of(bid), code="no_violation")
        closed_stale = await act(c, m, cid, "dismiss", 1, await prev_of(bid))  # closed + stale rev: 404, no oracle
        cid = await fake_case(d, bid, mid)
        nokey = await c.post(f"{S}/cases/{cid}/actions", headers=m, json={
            "action": "dismiss", "reason_code": "no_violation", "expected_rev": 1,
            "expected_profile_rev": await prev_of(bid)})
        badkey = [await c.post(f"{S}/cases/{cid}/actions", headers={**h, "Idempotency-Key": k}, json={})
                  for h in (v, {}) for k in ("", "short")]  # non-staff / signed out: no key-format oracle
        unknown = None
        bad = [await act(c, m, cid, "nuke", 3, 0), await act(c, m, cid, "dismiss", 3, 0, code="because"),
               await act(c, m, cid, "dismiss", 3, 0, note="x\u200by")]
        return stale, stale_p, kept, rm, media, asset, clr, name, esc, esc_case, dis, bad, closed_stale, nokey, badkey, unknown
    stale, stale_p, kept, rm, media, asset, clr, name, esc, esc_case, dis, bad, closed_stale, nokey, badkey, unknown = run(go)
    assert all(r.status_code == 404 and r.json() == {"type": "about:blank", "title": "Not Found", "status": 404,
                                                     "instance": r.json()["instance"]} for r in badkey)
    assert closed_stale.status_code == 404
    assert nokey.status_code == 428 and nokey.json()["code"] == "idempotency_key_required"
    assert stale.status_code == 409 and stale.json()["code"] == "case_changed"
    assert stale_p.status_code == 409 and stale_p.json()["code"] == "subject_changed"
    assert kept["open"] and kept["rev"] == 1 and kept["claim"]["by"] and kept.get("acting") is None
    assert rm.status_code == 200 and media.status_code == 404 and asset is not None  # reads stop; the hold keeps it
    assert clr.status_code == 200 and clr.json()["profile_rev"] == rm.json()["profile_rev"] + 1 and name == "Tribe member"
    assert esc.json()["state"] == "open" and esc_case["severity"] == "S0" and esc_case["open"]
    assert dis.json()["state"] == "closed"
    assert [x.status_code for x in bad] == [422, 422, 422]
    assert db.safety_decisions.count_documents({"state": "applied"}) == 4  # one row per applied action (rm, clear, escalate, dismiss)


async def edit(c, b, p, i):
    await asyncio.sleep((i % 8) * 0.006)  # the author edit lands before, between or after the actions' steps (P3a-R1: 2 more writes)
    return await c.patch(ME, headers=b, json={"expected_rev": p, "fields": {"headline": {"value": f"edit {i}",
                                                                                           "audience": "campus"}}})


# ---------------------------------------------------------------- Q-7 · 200 races: two moderators and an author edit
def test_q7_200_races_zero_applied_twice_zero_applied_to_a_changed_subject(st):
    db, sink, fake = st

    async def go(c):
        d = identity_routes.db()
        b, bid, _, _ = await member(c, sink, "t19a4b@example.com", "Bilal")
        m1, m1id, _, _ = await member(c, sink, "t19a4m@example.com", "Mo")
        m2, m2id, _, _ = await member(c, sink, "t19a4n@example.com", "Ned")
        world(bid, m1id, m2id)
        await make_staff(d, m1id)
        await make_staff(d, m2id)
        twice = changed = applied = 0
        for i in range(200):
            budgets.reset()
            await d[cases.CASES].update_many({"subject": bid, "open": True}, {"$set": {"open": False}})  # last round's
            cid = await fake_case(d, bid, m1id)
            p = await prev_of(bid)
            res = await asyncio.gather(
                act(c, m1, cid, "clear_fields", 1, p, fields=["headline"]),
                act(c, m1, cid, "dismiss", 1, p, code="no_violation"),
                act(c, m2, cid, "dismiss", 1, p, code="no_violation"),
                edit(c, b, p, i))
            ok = [r for r in res[:3] if r.status_code == 200]
            applied += len(ok)
            twice += db.safety_decisions.count_documents({"case_id": cid, "state": "applied"}) > 1 or len(ok) > 1
            author_won = res[3].status_code == 200
            changed += any(r.json()["action"] == "clear_fields" for r in ok) and author_won
        return twice, changed, applied
    twice, changed, applied = run(go)
    assert twice == 0 and changed == 0 and applied >= 20, applied
    _measure("Q-7", {"rounds": 200, "applied_twice": twice, "applied_to_changed_subject": changed,
                     "actions_applied": applied, "must": 0})


# ---------------------------------------------------------------- Q-8 · 200 races: no pre-action grant, ETag or card
def test_q8_200_races_nothing_served_through_a_pre_action_grant_etag_or_card(st):
    db, sink, fake = st

    async def go(c):
        d = identity_routes.db()
        b, bid, bh, baid = await member(c, sink, "t19a5b@example.com", "Bilal")
        v, vid, _, _ = await member(c, sink, "t19a5v@example.com", "Vik")
        lead, lid, _, _ = await member(c, sink, "t19a5l@example.com", "Lead")
        world(bid, vid, lid)
        await make_staff(d, lid, role="lead")
        leaks = racing_served = 0
        for i in range(200):
            budgets.reset()
            g = (await read_grant(c, v, baid)).json()["read_grant"]
            card = await c.get(CARD.format(bh), headers=v)
            etag = card.headers.get("etag")
            cid = await fake_case(d, bid, lid)
            res = await asyncio.gather(act(c, lead, cid, "hide_profile", 1, await prev_of(bid)),
                                       fetch(c, v, baid, g), c.get(CARD.format(bh), headers={**v, "If-None-Match": etag}))
            assert res[0].status_code == 200, res[0].text
            racing_served += sum(r.status_code in (200, 304) for r in res[1:])  # before the action: allowed
            after = [await fetch(c, v, baid, g), await c.get(CARD.format(bh), headers={**v, "If-None-Match": etag}),
                     await c.get(CARD.format(bh), headers=v)]
            leaks += sum(r.status_code != 404 or len(r.content) > 200 for r in after)
            cid = await fake_case(d, bid, lid)
            assert (await act(c, lead, cid, "unhide_profile", 1, await prev_of(bid))).status_code == 200
        return leaks, racing_served
    leaks, racing = run(go)
    assert leaks == 0
    _measure("Q-8", {"rounds": 200, "post_action_uses": 600, "served_after_action": leaks, "must": 0,
                     "served_while_racing_before_commit": racing})
