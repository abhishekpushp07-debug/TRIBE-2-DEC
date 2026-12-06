"""Tribe 12 P2 · CS-161 contract snapshot, parity, canonical errors (REQ-6-9, JRN-3-5, Q-2, Q-3)."""
import asyncio
import copy
import json
import sys
from pathlib import Path

import httpx
import pytest
from fastapi.routing import APIRoute

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.identity.tests.support import H, MEASURE_DIR, email_ticket, ident  # noqa: E402,F401
from modules.platform_api import budgets, contract  # noqa: E402
from modules.platform_release import candidate  # noqa: E402

A = "/api/v1/auth"


def _resp(spec, method, path):
    s = spec["paths"][path][method]["responses"]["200"]["content"]["application/json"]["schema"]
    return contract._deref(spec, s)


def _body(spec, method, path):
    return contract._deref(spec, spec["paths"][path][method]["requestBody"]["content"]["application/json"]["schema"])


def test_snapshot_is_what_is_served_and_n1_parity_is_clean():
    assert contract.load(contract.SNAPSHOT) == contract.served()  # REQ-6: the published contract matches reality
    cid, n1 = contract.last_released()
    released = {p.parent.name for p in contract.RELEASE_DIR.glob("*/closeout-*.json")
                if contract.load(p).get("status") == "Released"}  # T13: N-1 moves with each Released candidate
    assert cid in released and cid != "T11-C1" and contract.diff(n1, contract.served()) == []
    assert contract.gate() == []


SEEDS = {  # JRN-3: one mutation per non-additive kind
    "removed_field": lambda s: _resp(s, "get", f"{A}/devices")["properties"].pop("next_cursor"),
    "changed_type": lambda s: _resp(s, "post", f"{A}/email/request")["properties"]["expires_in"].update(type="string"),
    "new_required_request_field": lambda s: (_body(s, "post", f"{A}/email/request")["properties"].update(
        nonce={"type": "string"}), _body(s, "post", f"{A}/email/request").setdefault("required", []).append("nonce")),
    "response_field_made_required": lambda s: _resp(s, "get", f"{A}/me").setdefault("required", []).append("csrf_token"),
    "removed_path": lambda s: s["paths"].pop(f"{A}/methods"),
    "removed_method": lambda s: s["paths"][f"{A}/devices/{{session_id}}"].pop("patch"),
}


@pytest.mark.parametrize("kind", list(SEEDS))
def test_jrn3_q2_each_breaking_kind_is_caught_and_named(kind):
    snap = contract.load(contract.SNAPSHOT)
    new = copy.deepcopy(snap)
    SEEDS[kind](new)
    found = contract.diff(snap, new)
    assert found and {f["kind"] for f in found} == {kind}, found
    with pytest.raises(RuntimeError, match="contract test fails"):
        _cut_with(current=new, snapshot=snap)


def test_jrn3_additive_field_passes_once_the_snapshot_is_updated():
    snap = contract.load(contract.SNAPSHOT)
    new = copy.deepcopy(snap)
    _resp(new, "get", f"{A}/me")["properties"]["hint"] = {"type": "string"}  # optional, new
    new["paths"]["/api/v1/new_thing"] = {"get": {"responses": {"200": {"description": "ok"}}}}
    assert contract.diff(snap, new) == []
    assert contract.diff(new, new) == []  # the updated snapshot
    q2 = {"seeded_breaking": len(SEEDS), "caught": sum(bool(contract.diff(snap, _seeded(k))) for k in SEEDS),
          "additive_passes": contract.diff(snap, new) == []}
    assert q2["caught"] == 6
    (MEASURE_DIR / "t12_q2.json").write_text(json.dumps({**q2, "missed": q2["seeded_breaking"] - q2["caught"]}))


def _seeded(kind):
    s = copy.deepcopy(contract.load(contract.SNAPSHOT))
    SEEDS[kind](s)
    return s


def _cut_with(**kw):
    real = contract.gate

    def gate(current=None, snapshot=None, clients=None):
        return real(kw.get("current", current), kw.get("snapshot", snapshot), kw.get("clients", clients))
    orig, contract.gate = contract.gate, gate
    try:
        return candidate.contract_identity()
    finally:
        contract.gate = orig


def test_jrn4_client_requiring_a_field_the_n1_lacks_refuses_the_cut(tmp_path):
    use = contract.load(contract.CLIENT_FILES["mobile"])
    use["uses"][6]["requires"] = [*use["uses"][6]["requires"], "account.display_name"]  # GET /me
    use["uses"][7]["requires"] = [*use["uses"][7]["requires"], "devices[].ip"]
    p = tmp_path / "api-use.json"
    p.write_text(json.dumps(use))
    found = contract.client_findings(use, contract.last_released()[1])
    assert {(f["kind"], f["field"]) for f in found} == {("missing_response_field", "account.display_name"),
                                                        ("missing_response_field", "devices[].ip")}
    optional = contract.load(contract.CLIENT_FILES["web"])
    optional["uses"][6]["requires"] = [*optional["uses"][6]["requires"], "csrf_token"]  # sent only to cookie clients
    assert [f["kind"] for f in contract.client_findings(optional, contract.last_released()[1])] == [
        "response_field_not_always_sent"]
    with pytest.raises(RuntimeError, match="contract test fails"):
        _cut_with(clients={"mobile": p, "web": contract.CLIENT_FILES["web"]})
    assert _cut_with()["n1_released"] == contract.last_released()[0]  # the real files: the cut is allowed


# ----------------------------------------------------------------------------------------------- JRN-5, Q-3
def test_jrn5_q3_route_sweep_every_error_is_a_problem(ident, monkeypatch):  # noqa: F811
    _db, sink, _ = ident
    import server
    from modules.identity.tests.support import app as fresh_identity_clients
    from modules.platform_flags import store
    from modules.platform_probe import routes as probe_routes

    async def go():  # this loop's own database clients (earlier tests in the worker closed theirs)
        fresh_identity_clients()
        store._client = None
        store.reset_cache()
        probe_routes._client = None
        budgets.reset()
        from motor.motor_asyncio import AsyncIOMotorClient  # noqa: PLC0415
        own = AsyncIOMotorClient(server.mongo_url, maxPoolSize=4)  # T13: and server.py's own (status routes)
        monkeypatch.setattr(server, "db", own[server.db.name])
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=server.app), base_url="http://t",
                                     headers=H) as c:
            t = await email_ticket(c, sink, "t12-sweep@example.com", "9.6.1.1")
            s = (await c.post(f"{A}/session", json={"ticket": t["ticket"], "age_confirmed": True})).json()
            auth = {"authorization": f"Bearer {s['access_token']}"}
            seen = []
            routes = [r for r in server.app.routes if isinstance(r, APIRoute) and r.path.startswith("/api")]
            for r in routes:
                path = r.path.replace("{", "").replace("}", "")  # any path parameter: a literal that matches nothing
                for m in sorted(r.methods):
                    for who in ({}, auth):
                        for kw in ({}, {"content": b"{not json"}, {"json": {"label": "", "email": 7, "code": None}},
                                   {"json": []}, {"params": {"limit": "lots", "cursor": "x" * 2000}}):
                            x = await c.request(m, path, headers={**who, "content-type": "application/json"}, **kw)
                            seen.append((m, r.path, x.status_code, x.headers.get("content-type", ""), x.content))
                    wrong = "PUT" if "PUT" not in r.methods else "PATCH"
                    x = await c.request(wrong, path, headers=auth)
                    seen.append((wrong, r.path, x.status_code, x.headers.get("content-type", ""), x.content))
            x = await c.patch(f"{A}/devices/{s['session_id']}", json={"label": ""}, headers=auth)
        own.close()
        return seen, x
    seen, empty_label = asyncio.run(go())
    errors = [x for x in seen if x[2] >= 400]
    def is_problem(x):
        if x[0] == "HEAD":  # no body by definition: the headers say problem
            return x[3].startswith("application/problem+json")
        try:
            return x[3].startswith("application/problem+json") and {"type", "title", "status"} <= set(json.loads(x[4]))
        except ValueError:
            return False
    bad = [(*x[:4], x[4][:80]) for x in errors if not is_problem(x)]
    assert bad == []  # Q-3: 0 non-problem error bodies
    for m, p, st, _, body in errors:
        if st == 422 and m != "HEAD":
            b = json.loads(body)
            assert "code" in b, (m, p, body[:300])
            assert b["code"] == "validation_failed" and b["errors"] and {"field", "reason"} <= set(b["errors"][0])
    assert empty_label.status_code == 422 and empty_label.json()["errors"][0]["field"] == "label"
    assert "input" not in empty_label.text
    by_status: dict = {}
    for x in errors:
        by_status[str(x[2])] = by_status.get(str(x[2]), 0) + 1
    (MEASURE_DIR / "t12_q3.json").write_text(json.dumps({
        "routes": len({(m, p) for m, p, *_ in seen}), "requests": len(seen), "error_responses": len(errors),
        "non_problem": len(bad), "by_status": by_status}))
