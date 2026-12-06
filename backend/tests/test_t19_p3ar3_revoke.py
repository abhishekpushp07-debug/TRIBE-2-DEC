"""Tribe 19 P3a-R3: revoking a staff grant releases every claim the account holds, per case on the claim fence, in the
same audited operation (IDs only). One event loop and one client."""
from modules.identity import routes as identity_routes
from modules.safety import ops as safety_ops
from tests.test_t19_p3a1_staff import (S, av, bl, bulk, de, ident, make_staff, member, prof, rd, run, st,  # noqa: F401
                                       stor, triage)
from tests.test_t19_p3a2_actions import act, fake_case, prev_of, world


def test_revoke_releases_live_claims_and_the_next_claimant_gets_the_case_at_once(st):
    db, sink, fake = st

    async def go(c):
        d = identity_routes.db()
        a, aid, _, _ = await member(c, sink, "t19r3a@example.com", "Asha")
        b, bid, _, _ = await member(c, sink, "t19r3b@example.com", "Bilal")
        x, xid, _, _ = await member(c, sink, "t19r3x@example.com", "Xena")
        world(aid, bid, xid)
        await make_staff(d, aid)
        await make_staff(d, bid)
        cid = await fake_case(d, xid, aid)
        await d["safety_cases"].update_one({"_id": cid}, {"$set": {"severity": "S0", "claim_seq": 1}})
        fence_a = (await d["safety_cases"].find_one({"_id": cid}))["claim"]["fence"]
        before = (await c.post(f"{S}/claims", headers=b)).json()  # held by A: nothing for B
        out = await safety_ops.run(d, "staff", "tests", "p3a-r3 revoke", sub="revoke", account=aid)
        after = (await c.post(f"{S}/claims", headers=b)).json()
        renew = await c.post(f"{S}/claims/{cid}/renew", headers=a)
        read = await c.get(f"{S}/cases/{cid}", headers=a)
        action = await act(c, a, cid, "dismiss", 1, await prev_of(xid))
        unknown = await c.get(f"{S}/cases/case_nope", headers=a)
        audit = await d["identity_audit"].find_one({"action": "safety_ops:staff_revoke", "account_id": aid})
        return cid, fence_a, before, out, after, renew, read, action, unknown, audit, (aid, bid, xid)
    cid, fence_a, before, out, after, renew, read, action, unknown, audit, ids = run(go)
    assert before["claim"] is None
    assert out["revoked"] is True and out["released_case_ids"] == [cid]
    assert after["claim"]["case_id"] == cid and after["claim"]["claim"]["fence"] > fence_a  # back in the queue at once
    for r in (renew, read, action):
        strip = lambda j: {k: v for k, v in j.items() if k != "instance"}  # noqa: E731
        assert r.status_code == 404 and strip(r.json()) == strip(unknown.json())  # the canonical 404
    assert audit is not None and audit.get("released_case_ids") == [cid]
    assert "@" not in str(audit)  # IDs only
