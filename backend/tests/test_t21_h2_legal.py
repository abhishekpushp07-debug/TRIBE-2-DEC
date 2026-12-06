"""Tribe 21 H2 (REQ-187, REQ-188, JRN-129, D-98): the server vocab sends a legal case's one allowed action, and
`legal release` closes the legal case (one decision-log row), stops its escalations and takes it out of the queues.
Synthetic legal cases only. One event loop and one Mongo client per test."""
import json
from datetime import timedelta
from pathlib import Path

from modules.identity import routes as identity_routes
from modules.safety import cases, deadlines, policy
from modules.safety import ops as safety_ops
from tests.test_t19_p3a1_staff import (  # noqa: F401
    S,
    av,
    bl,
    bulk,
    de,
    ident,
    member,
    prof,
    rd,
    st,
    stor,
    triage,
)
from tests.test_t19_p3a2_actions import world
from tests.test_t20_p2a21_appeals import run
from tests.test_t20_p3a1_legal import intake, legal_lead, refused

MEASURE = Path("/app/docs/evidence/tribe/phase-021/H2/measure.json")


def test_req187_vocab_is_the_instruction_action_only():
    for instr, act in (("restrict", "hide_profile"), ("remove_avatar", "remove_avatar"), ("preserve", "preserve")):
        v = policy.staff_vocab("lead", {"instruction": instr, "state": "received"})
        assert v["actions"] == [act] and v["escalate_lanes"] == [] and v["clearable_fields"] == []
        assert sorted(v) == sorted(policy.staff_vocab("lead"))  # same shape: additive for old clients
        assert policy.staff_vocab("lead", {"instruction": instr, "state": "applied"})["actions"] == []
    assert policy.staff_vocab("lead", {"instruction": "unknown", "state": "received"})["actions"] == []
    assert "dismiss" in policy.staff_vocab("lead")["actions"]  # a non-legal case keeps the full role vocab


def test_jrn129_preserve_case_vocab_then_release_closes_stops_escalations_and_leaves_queues(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        _, bid, bh, _ = await member(c, sink, "t21h2b@example.com", "Bilal")
        lh, lid, _, _ = await member(c, sink, "t21h2l@example.com", "Legal")
        world(bid, lid)
        await legal_lead(d, lid)
        out = await intake(d, lid, bh, instruction="preserve")
        cid = out["case_id"]
        cl = (await c.post(f"{S}/claims", headers=lh)).json()["claim"]
        read_ = (await c.get(f"{S}/cases/{cid}", headers=lh)).json()
        case = await d[cases.CASES].find_one({"_id": cid})
        th = deadlines.thresholds(case)
        p50 = await deadlines.watch_once(d, "h2-w", now=th["p50"] + timedelta(seconds=1))
        q_before = (await cases.queues(d))["L"]
        api_q = (await c.get(f"{S}/queues", headers=lh)).json()["queues"]["L"]
        rel = await safety_ops.run(d, "legal", lid, "court order lifted", sub="release", case=cid)
        after = await d[cases.CASES].find_one({"_id": cid})
        rows = [r async for r in d["safety_decisions"].find({"case_id": cid, "action": "legal_release"})]
        p80 = await deadlines.watch_once(d, "h2-w", now=th["p80"] + timedelta(seconds=1))
        after80 = await d[cases.CASES].find_one({"_id": cid})
        q_after = (await cases.queues(d))["L"]
        api_after = (await c.get(f"{S}/queues", headers=lh)).json()["queues"]["L"]
        second = await refused(safety_ops.run(d, "legal", lid, "court order lifted", sub="release", case=cid))
        # crash between the close and its decision row: the next release writes the row once, then refuses
        await d["safety_decisions"].delete_one({"_id": rows[0]["_id"]})
        resumed = await safety_ops.run(d, "legal", lid, "court order lifted", sub="release", case=cid)
        third = await refused(safety_ops.run(d, "legal", lid, "court order lifted", sub="release", case=cid))
        rows2 = await d["safety_decisions"].count_documents({"case_id": cid, "action": "legal_release"})
        return {"claimed": cl["case_id"] == cid, "vocab_actions": read_["vocab"]["actions"],
                "vocab_escalate": read_["vocab"]["escalate_lanes"], "legal_state_read": read_["legal"]["state"],
                "p50_fired": p50.get("fired"), "q_before_open": q_before["open"], "api_before_open": api_q["open"],
                "rel": {k: rel[k] for k in ("case_id", "hold_released")},
                "after": {k: after.get(k) for k in ("open", "state", "claim")}, "legal_state": after["legal"]["state"],
                "rows": len(rows), "row": {k: rows[0].get(k) for k in ("state", "action", "reason_code", "staff",
                                                                         "subject", "basis")},
                "row_has_reference": "SYNTHETIC" in json.dumps(rows[0], default=str),
                "p80_after_release": p80, "escalations": {k: bool(v) for k, v in (after80.get("escalations") or {}).items()
                                                          if k in ("p50", "p80")},
                "q_after_open": q_after["open"], "api_after_open": api_after["open"],
                "second_refused": second, "resumed": resumed["case_id"] == cid, "third_refused": third,
                "rows_after_resume": rows2, "lid": lid, "bid": bid}

    out = run(go)
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    MEASURE.write_text(json.dumps({"jrn129": {k: v for k, v in out.items() if k not in ("lid", "bid")}}, indent=1, default=str) + "\n")
    assert out["claimed"] and out["vocab_actions"] == ["preserve"] and out["vocab_escalate"] == []
    assert out["legal_state_read"] == "received" and out["p50_fired"] and out["p50_fired"][0][1] == "p50"
    assert out["q_before_open"] == 1 and out["api_before_open"] == 1
    assert out["after"] == {"open": False, "state": "closed", "claim": None} and out["legal_state"] == "released"
    assert out["rows"] == 1 and out["row"] == {"state": "applied", "action": "legal_release", "reason_code": "legal_release",
                                               "staff": out["lid"], "subject": out["bid"], "basis": "legal"}
    assert not out["row_has_reference"]
    assert out["p80_after_release"] == {} and out["escalations"] == {"p50": True}
    assert out["q_after_open"] == 0 and out["api_after_open"] == 0
    assert out["second_refused"] and out["resumed"] and out["third_refused"] and out["rows_after_resume"] == 1
