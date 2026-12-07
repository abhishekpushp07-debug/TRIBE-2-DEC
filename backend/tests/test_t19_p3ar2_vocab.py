"""Tribe 19 P3a-R2 · D-79: the case read returns the subject's profile_rev and the staff vocab (from
safety/policy.py), so the Expo console sends what the server decided. One event loop and one client."""
import json

from modules.identity import routes as identity_routes
from modules.safety import policy
from tests.test_t19_p3a1_staff import (S, av, bl, bulk, de, ident, make_staff, member, prof, rd, run, st,  # noqa: F401
                                       stor, triage)
from tests.test_t19_p3a2_actions import act, fake_case, prev_of, world


def test_case_read_profile_rev_applies_vocab_role_filtered_and_identity_free(st):
    db, sink, fake = st

    async def go(c):
        d = identity_routes.db()
        b, bid, bh, _ = await member(c, sink, "t19r2b@example.com", "Bina")
        lead, lid, lh, _ = await member(c, sink, "t19r2l@example.com", "Lea")
        mod, mid, mh, _ = await member(c, sink, "t19r2m@example.com", "Moe")
        s2, s2id, s2h, _ = await member(c, sink, "t19r2s@example.com", "Sia")
        world(bid, lid, mid, s2id)
        await make_staff(d, lid, role="lead")
        await make_staff(d, mid)
        await c.patch("/api/v1/profile/me", headers=b, json={"expected_rev": await prev_of(bid),
                                                            "fields": {"headline": {"value": "hi", "audience": "campus"}}})
        cm = await fake_case(d, bid, mid)
        as_mod = (await c.get(f"{S}/cases/{cm}", headers=mod)).json()
        await d["safety_cases"].update_one({"_id": cm}, {"$set": {"open": False, "state": "test_reset"}})
        cm2 = await fake_case(d, s2id, mid)  # T20 H1 (REQ-157): a moderator's hide_profile applies
        as_mod2 = (await c.get(f"{S}/cases/{cm2}", headers=mod)).json()
        mod_hide = await act(c, mod, cm2, "hide_profile", as_mod2["rev"], as_mod2["subject"]["profile_rev"])
        await d["safety_cases"].update_one({"_id": cm2}, {"$set": {"open": False, "state": "test_reset"}})
        cl = await fake_case(d, bid, lid)
        as_lead = (await c.get(f"{S}/cases/{cl}", headers=lead)).json()
        applied = await act(c, lead, cl, "hide_profile", as_lead["rev"], as_lead["subject"]["profile_rev"])
        return as_mod, as_lead, applied, await prev_of(bid), (bid, bh, lid, lh, mid, mh, s2id, s2h), mod_hide
    as_mod, as_lead, applied, prev, ids, mod_hide = run(go)
    assert mod_hide.status_code == 200 and mod_hide.json()["action"] == "hide_profile", mod_hide.text
    assert as_lead["subject"]["profile_rev"] == prev and prev >= 1
    assert applied.status_code == 200 and applied.json()["action"] == "hide_profile"
    assert as_lead["vocab"] == policy.staff_vocab("lead")
    assert as_lead["vocab"]["reason_codes"] == list(policy.REASON_CODES)
    assert "unhide_profile" in as_lead["vocab"]["actions"]
    assert "unhide_profile" not in as_mod["vocab"]["actions"] and "hide_profile" in as_mod["vocab"]["actions"]
    assert set(as_mod["vocab"]) == {"reason_codes", "actions", "clearable_fields", "escalate_lanes",
                                    "restrict_capabilities", "restrict_durations",  # T21 P1: additive
                                    "action_reasons"}  # T21 P4c (D-109): additive
    blob = json.dumps([as_mod["vocab"], as_lead["vocab"]])
    assert not any(x and x in blob for x in ids)  # no account or handle, so no reporter identity
