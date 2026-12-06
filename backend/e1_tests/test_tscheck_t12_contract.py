"""T12 JRN-3..5 / REQ-6..9, Q-2, Q-3: snapshot parity, seeded drift, candidate refusal, canonical errors sweep.
Mutations are applied to in-memory copies only (nothing on disk changes, so nothing to revert)."""
import copy
import json
import sys

import httpx
import pytest

sys.path.insert(0, "/app/backend/e1_tests")
import devhelp as dh  # noqa: E402
from modules.platform_api import contract  # noqa: E402
from modules.platform_release import candidate  # noqa: E402

BASE = "http://localhost:8001"


def norm(d):
    return json.loads(json.dumps(d, sort_keys=True))


@pytest.fixture(scope="module")
def live():
    public = httpx.get(BASE + "/api/openapi.json", timeout=15).json()
    assert "/api/v1/integrations/aitools-link" not in public["paths"]  # hidden route never served publicly
    spec = contract.served()  # public OpenAPI + declared x-hidden (T12-R2)
    assert norm({k: v for k, v in spec.items() if k != "x-hidden"})["paths"] == norm(public)["paths"]
    assert "/api/v1/integrations/aitools-link" in spec["x-hidden"]["paths"]
    return spec


def test_snapshot_equals_served(live):
    snap = json.load(open(contract.SNAPSHOT))
    assert norm(snap) == norm(live)
    assert contract.diff(snap, live) == []


def _m1(s): del s["components"]["schemas"]["AccountOut"]["properties"]["age_state"]; s["components"]["schemas"]["AccountOut"]["required"].remove("age_state")  # noqa: E501,E702
def _m2(s): s["components"]["schemas"]["AccountOut"]["properties"]["id"]["type"] = "integer"  # noqa: E704
def _m3(s): s["components"]["schemas"]["SessionIn"]["properties"]["nonce"] = {"type": "string"}; s["components"]["schemas"]["SessionIn"]["required"].append("nonce")  # noqa: E501,E702
def _m4(s): s["components"]["schemas"]["MeOut"]["required"].append("csrf_token")  # noqa: E704
def _m5(s): del s["paths"]["/api/v1/auth/methods"]  # noqa: E704
def _m6(s): del s["paths"]["/api/v1/auth/devices/{session_id}"]["delete"]  # noqa: E704


MUTS = [(_m1, "removed_field"), (_m2, "changed_type"), (_m3, "new_required_request_field"),
        (_m4, "response_field_made_required"), (_m5, "removed_path"), (_m6, "removed_method")]


@pytest.mark.parametrize("mut,kind", MUTS, ids=[k for _, k in MUTS])
def test_seeded_breaking_change_caught_and_named(live, mut, kind, monkeypatch):
    snap = json.load(open(contract.SNAPSHOT))
    m = copy.deepcopy(live)
    mut(m)
    f = contract.diff(snap, m)
    assert kind in {x["kind"] for x in f}, f
    g = contract.gate(current=m, snapshot=snap)
    assert any(x["kind"] == kind for x in g)
    # candidate tool refuses (check only: contract_identity raises before anything is cut)
    monkeypatch.setattr(contract, "served", lambda: m)
    with pytest.raises(RuntimeError, match="contract test fails"):
        candidate.contract_identity()


def test_additive_passes_after_snapshot_update(live, monkeypatch):
    snap = json.load(open(contract.SNAPSHOT))
    m = copy.deepcopy(live)
    m["components"]["schemas"]["AccountOut"]["properties"]["nickname"] = {"type": "string"}
    assert contract.diff(snap, m) == []
    assert contract.gate(current=m, snapshot=m) == []
    monkeypatch.setattr(contract, "served", lambda: live)
    assert candidate.contract_identity()["n1_released"]  # real contract: gate is green


def _is_problem(r):
    if not r.headers.get("content-type", "").startswith("application/problem+json"):
        return False
    b = r.json()
    return isinstance(b, dict) and b.get("status") == r.status_code and "title" in b


def test_invalid_bodies_422_problem_and_sweep(live):
    aid, sess = dh.make_account("t12c", ["ios"])
    try:
        sid, t = sess[0]
        A = {**dh.auth(t), "content-type": "application/json"}
        nonproblem, missing422 = [], []
        with httpx.Client(base_url=BASE, timeout=15) as c:
            for p, ops in live["paths"].items():
                for meth, op in ops.items():
                    url = p.replace("{session_id}", sid).replace("{method_id}", "mth_tscheck_none")
                    has_body = "requestBody" in op
                    reqs = [(meth, url, {}, None), (meth, url, {"content-type": "application/json"}, "{bad"),
                            ("put", url, A, "{}"), (meth, url + "/tscheck-nope", A, None)]
                    if has_body:
                        reqs += [(meth, url, A, b) for b in ("{}", "[]", "{bad", '{"label":""}', "null")]
                    for m, u, h, b in reqs:
                        r = c.request(m.upper(), u, headers=h, content=b)
                        if r.status_code >= 400 and not _is_problem(r):
                            nonproblem.append((m, u, r.status_code, r.text[:80]))
                    if has_body:
                        r = c.request(meth.upper(), url, headers=A, content="[]")
                        if r.status_code == 429:  # our own sweep tripped the budget: honour Retry-After once
                            import time
                            time.sleep(int(r.headers.get("retry-after", "2")) + 0.5)
                            r = c.request(meth.upper(), url, headers=A, content="[]")
                        ok = r.status_code == 422 and _is_problem(r) and isinstance(r.json().get("errors"), list) \
                            and r.json()["errors"] and {"field", "reason"} <= set(r.json()["errors"][0])
                        staff_gate = r.status_code == 404 and p.startswith("/api/v1/safety/")  # T19 P3a-2: REQ-139,
                        # the staff gate answers a non-staff caller with the canonical 404 before any body is read
                        if not ok and not staff_gate:
                            missing422.append((meth, p, r.status_code, r.text[:120]))
            r = c.patch(f"/api/v1/auth/devices/{sid}", headers=A, content='{"label":""}')
            assert r.status_code == 422 and r.json()["errors"][0]["field"] == "label", r.text[:200]
        assert not nonproblem, nonproblem[:8]
        assert not missing422, missing422
    finally:
        dh.delete_accounts([aid])
