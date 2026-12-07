"""Tribe 21 P4c (D-109): one canonical per-action reason map. Restricting an account for `no_violation`,
`needs_senior_review` or `legal` contradicts itself, so those are refused with `422 reason_not_for_action` before
anything is read or written; every other action keeps the full list; the legal path is untouched (no legal
instruction maps to `restrict_account`). The console vocab carries the per-action list (additive)."""
import json
from pathlib import Path

from modules import trust
from modules.identity import routes as identity_routes
from modules.safety import actions, cases, policy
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
from tests.test_t19_p3a2_actions import act, fake_case, prev_of, world
from tests.test_t20_p2a21_appeals import LANES_A
from tests.test_t21_p1_trust import run

MEASURE = Path("/app/docs/evidence/tribe/phase-021/P4/measure.json")
EXCLUDED = ("no_violation", "needs_senior_review", "legal")


def _measure(key, value):
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


def test_the_map_and_the_vocab():
    assert policy.reasons_for("restrict_account") == [r for r in policy.REASON_CODES if r not in EXCLUDED]
    for a in policy.ACTIONS + ("preserve",):
        if a != "restrict_account":
            assert policy.reasons_for(a) == list(policy.REASON_CODES), a  # every other action unchanged
    for role in ("moderator", "lead"):
        v = policy.staff_vocab(role)
        assert sorted(v["action_reasons"]) == sorted(v["actions"])
        assert v["action_reasons"]["restrict_account"] == policy.reasons_for("restrict_account")
        assert v["reason_codes"] == list(policy.REASON_CODES)  # the existing field is unchanged
    # the legal path: no instruction maps to restrict_account; the instructed action keeps every reason
    assert "restrict_account" not in policy.LEGAL_INSTRUCTIONS.values()
    for ins, a in policy.LEGAL_INSTRUCTIONS.items():
        v = policy.staff_vocab("lead", {"instruction": ins, "state": "received"})
        assert v["actions"] == [a] and v["action_reasons"] == {a: list(policy.REASON_CODES)}
    assert policy.staff_vocab("lead", {"instruction": "restrict", "state": "applied"})["action_reasons"] == {}


def test_excluded_reasons_are_refused_and_change_nothing(st):  # noqa: F811
    _db, sink, _fake = st

    async def go(c):
        d = identity_routes.db()
        _b, bid, _, _ = await member(c, sink, "t21p4cb@example.com", "Bina")
        m, mid, _, _ = await member(c, sink, "t21p4cm@example.com", "Mod")
        world(bid, mid)
        await make_staff(d, mid, role="moderator", lanes=LANES_A)
        cid = await fake_case(d, bid, mid)
        vocab = (await c.get(f"{S}/cases/{cid}", headers=m)).json()["vocab"]["action_reasons"]
        snap = lambda: (d[trust.RESTRICTIONS].count_documents({"account": bid}),
                        d[actions.DECISIONS].count_documents({"case": cid}))
        before = [await x for x in snap()]
        refused = {}
        for code in EXCLUDED:
            r = await act(c, m, cid, "restrict_account", 1, await prev_of(bid), code=code,
                          capabilities=["profile.edit"], duration="24h")
            refused[code] = [r.status_code, r.json().get("code"), r.headers.get("content-type", "").split(";")[0]]
        mid_state = [await x for x in snap()]
        case_rev = (await d[cases.CASES].find_one({"_id": cid}))["rev"]
        ok = await act(c, m, cid, "restrict_account", 1, await prev_of(bid), code="harassment",
                       capabilities=["profile.edit"], duration="24h")
        after = [await x for x in snap()]
        cid2 = await fake_case(d, bid, mid)  # another action keeps `no_violation`
        dismiss = await act(c, m, cid2, "dismiss", 1, await prev_of(bid), code="no_violation")
        return {"vocab": vocab, "before": before, "refused": refused, "mid": mid_state, "case_rev": case_rev,
                "ok": ok.status_code, "after": after, "dismiss": dismiss.status_code}

    out = run(go)
    _measure("p4c_reasons", {"refused": out["refused"], "rows_before": out["before"], "rows_after_refusals": out["mid"],
                             "allowed": out["ok"], "rows_after_allowed": out["after"], "dismiss_no_violation": out["dismiss"],
                             "restrict_reasons": out["vocab"]["restrict_account"]})
    assert out["vocab"]["restrict_account"] == policy.reasons_for("restrict_account")
    assert out["vocab"]["dismiss"] == list(policy.REASON_CODES)
    for code in EXCLUDED:
        assert out["refused"][code] == [422, "reason_not_for_action", "application/problem+json"], code
    assert out["mid"] == out["before"] == [0, 0] and out["case_rev"] == 1  # nothing was written
    assert out["ok"] == 200 and out["after"][0] == 1
    assert out["dismiss"] == 200
