"""Tribe 21 P4a (REQ-198): the staff case read carries the subject's active restrictions (additive), so the console
can show a lead the restriction and its Lift. IDs, capabilities and until only. The case read keeps its live-access
rule (`access.decide`): anyone else gets the canonical 404, unchanged."""
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

from modules import trust
from modules.identity import routes as identity_routes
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
)
from tests.test_t19_p3a2_actions import fake_case, world
from tests.test_t20_p2a21_appeals import LANES_A
from tests.test_t21_p1_trust import restrict, run

MEASURE = Path("/app/docs/evidence/tribe/phase-021/P4/measure.json")


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


def test_req198_case_read_lists_the_subjects_active_restrictions_for_live_staff_only(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        b, bid, _, _ = await member(c, sink, "t21p4b@example.com", "Bina")
        m, mid, _, _ = await member(c, sink, "t21p4m@example.com", "Mod")
        m2, m2id, _, _ = await member(c, sink, "t21p4n@example.com", "Moe")
        ld, ldid, _, _ = await member(c, sink, "t21p4l@example.com", "Lead")
        world(bid, mid, m2id, ldid)
        for acc in (mid, m2id):
            await make_staff(d, acc, role="moderator", lanes=LANES_A)
        await make_staff(d, ldid, role="lead", lanes=LANES_A)
        before = (await c.get(f"{S}/cases/{await fake_case(d, bid, ldid)}", headers=ld)).json()["restrictions"]
        r = await restrict(c, m, await fake_case(d, bid, mid), bid, ["profile.edit", "relationships.block_mute"], "7d")
        did = r.json()["decision_id"]
        # an ended row is never listed
        await d[trust.RESTRICTIONS].insert_one({"_id": "dec_t21p4_ended", "account": bid, "capabilities": ["profile.edit"],
                                                 "until": datetime.now(UTC) - timedelta(minutes=1), "lifted_at": None})
        lead_case = await fake_case(d, bid, ldid)
        seen = (await c.get(f"{S}/cases/{lead_case}", headers=ld)).json()["restrictions"]
        mod_seen = (await c.get(f"{S}/cases/{await fake_case(d, bid, mid)}", headers=m)).json()["restrictions"]
        other = await c.get(f"{S}/cases/{lead_case}", headers=m2)  # no live claim on it: the canonical 404
        stranger = await c.get(f"{S}/cases/{lead_case}", headers=b)  # not staff: the canonical 404
        row = await d[trust.RESTRICTIONS].find_one({"_id": did})
        lift = await c.post(f"{S}/restrictions/{did}/lift", headers=ld, json={"reason_code": "no_violation"})
        after = (await c.get(f"{S}/cases/{lead_case}", headers=ld)).json()["restrictions"]
        return {"before": before, "seen": seen, "mod_seen": mod_seen, "other": [other.status_code, other.content == stranger.content],
                "stranger": stranger.status_code, "did": did, "until": row["until"], "lift": lift.status_code, "after": after}

    out = run(go)
    _measure("req198_case_read", {"before": len(out["before"]), "listed": len(out["seen"]),
                                  "keys": sorted(out["seen"][0]) if out["seen"] else [],
                                  "moderator_sees": len(out["mod_seen"]), "no_live_claim": out["other"],
                                  "not_staff": out["stranger"], "lift": out["lift"], "after_lift": len(out["after"])})
    assert out["before"] == [] and len(out["seen"]) == 1 and out["mod_seen"] == out["seen"]
    s = out["seen"][0]
    assert sorted(s) == ["capabilities", "restriction_id", "until"]
    assert s["restriction_id"] == out["did"] and s["capabilities"] == ["profile.edit", "relationships.block_mute"]
    until = out["until"] if out["until"].tzinfo else out["until"].replace(tzinfo=UTC)
    assert datetime.fromisoformat(s["until"]) == until
    assert out["other"] == [404, True] and out["stranger"] == 404  # byte-identical to the not-staff answer (the unknown-route bytes)
    assert out["lift"] == 200 and out["after"] == []
