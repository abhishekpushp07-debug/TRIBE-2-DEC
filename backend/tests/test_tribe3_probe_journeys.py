# Tribe 3 independent journey checks (JRN-6 fencing after fix, 7, 9, 10, 12, 13 limiter XFF, 14), written by the
# Tribe 3 testing agent and folded into the suite in Tribe 6 P0 (REQ-3). Only throwaway tribe_probe_tester_*
# databases are created, under the harness quiet-database lock; each is dropped in teardown.
import asyncio
import glob
import json
import re
import sys
import time
from pathlib import Path

import pytest
import requests
from dotenv import dotenv_values
from pymongo import MongoClient

BACKEND = Path(__file__).resolve().parents[1]
REPO = BACKEND.parent
sys.path.insert(0, str(BACKEND))

from modules.platform_probe import outbox as ob  # noqa: E402
from modules.platform_probe import routes, tokens  # noqa: E402
from tests.harness.added_routes import ADDED_ROUTES  # noqa: E402
from tests.harness.quiet_db import quiet_db  # noqa: E402
from tests.not_here import shape  # noqa: E402  T8-C2: only `instance` (the path) may differ
from tests.worker_db import worker_db  # noqa: E402

ENV = dotenv_values(BACKEND / ".env")
FRONT = dotenv_values(REPO / "frontend" / ".env")
MOBILE = dotenv_values(REPO / "mobile" / ".env")
PUBLIC = FRONT["REACT_APP_BACKEND_URL"].rstrip("/")
WSS = PUBLIC.replace("https://", "wss://") + "/api/v1/probe/ws"
H = routes.TOKEN_HEADER


@pytest.fixture(scope="module")
def mongo():
    c = MongoClient(ENV["MONGO_URL"], serverSelectionTimeoutMS=5000)
    yield c
    c.close()


@pytest.fixture
def pdb(mongo):
    with quiet_db(), worker_db(ENV["MONGO_URL"], prefix="tribe_probe_tester_") as d:  # REQ-30: reused per worker
        yield d


@pytest.fixture(scope="module")
def tc():
    from fastapi.testclient import TestClient
    import server
    with TestClient(server.app) as c:
        yield c


# ---------------- JRN-12 token gate (in-process + public)
def test_jrn12_token_gate_inprocess(tc, pdb, mongo):
    routes_ = [r.path for r in routes.router.routes]
    assert set(routes_) == {"/api/v1/probe/facts", "/api/v1/probe/ping", "/api/v1/probe/ws"}, routes_
    unknown = tc.get("/api/v1/probe/nope_xyz")
    assert unknown.status_code == 404
    fresh = tokens.mint(pdb, 60)
    expired = tokens.mint(pdb, 1)
    time.sleep(2)
    used = tokens.mint(pdb, 60)
    assert tc.get("/api/v1/probe/ping", headers={H: used}).status_code == 200
    dbs_before = set(mongo.list_database_names())
    docs_before = sorted((d["_id"], d["used_at"]) for d in pdb.probe_tokens.find())
    cases = {"none": tc.get("/api/v1/probe/ping"),
             "expired": tc.get("/api/v1/probe/ping", headers={H: expired}),
             "used": tc.get("/api/v1/probe/ping", headers={H: used}),
             "ghost-db": tc.get("/api/v1/probe/ping", headers={H: "pt1.tester_ghost_zz." + "A" * 43})}
    for k, r in cases.items():
        assert r.status_code == 404, k
        assert shape(r, strict=True) == shape(unknown, strict=True), f"{k} body differs from unknown route"
        assert dict(r.headers).keys() == dict(unknown.headers).keys(), f"{k} headers differ"
    assert set(mongo.list_database_names()) == dbs_before, "refused call created a database"
    assert sorted((d["_id"], d["used_at"]) for d in pdb.probe_tokens.find()) == docs_before, "side effect"
    ok = tc.get("/api/v1/probe/ping", headers={H: fresh})
    assert ok.status_code == 200 and ok.json() == {"ok": True}
    assert tc.get("/api/v1/probe/ping", headers={H: fresh}).status_code == 404


def test_jrn12_token_gate_public(pdb):
    unknown = requests.get(f"{PUBLIC}/api/v1/probe/nope_xyz", timeout=15)
    none = requests.get(f"{PUBLIC}/api/v1/probe/ping", timeout=15)
    assert none.status_code == 404 and shape(none, strict=True) == shape(unknown, strict=True)
    fresh = tokens.mint(pdb, 60)
    r1 = requests.get(f"{PUBLIC}/api/v1/probe/ping", headers={H: fresh}, timeout=15)
    r2 = requests.get(f"{PUBLIC}/api/v1/probe/ping", headers={H: fresh}, timeout=15)
    assert (r1.status_code, r2.status_code) == (200, 404), (r1.status_code, r2.status_code)
    assert shape(r2, strict=True) == shape(unknown, strict=True)


# ---------------- JRN-13 facts
def test_jrn13_facts_inprocess_and_limiter(tc):
    routes.facts_limiter.__init__()
    r = tc.get("/api/v1/probe/facts")
    assert r.status_code == 200 and r.json() == {"db_topology": "standalone", "transactions": False}
    assert r.headers.get("cache-control") == "no-store"
    for m in ("POST", "PUT", "DELETE", "PATCH"):
        assert tc.request(m, "/api/v1/probe/facts").status_code == 404, m
    codes = [tc.get("/api/v1/probe/facts").status_code for _ in range(12)]
    assert codes[:9] == [200] * 9 and all(c == 404 for c in codes[9:]), codes
    routes.facts_limiter.__init__()


def test_jrn13_facts_public():
    r = requests.get(f"{PUBLIC}/api/v1/probe/facts", timeout=15)
    if r.status_code == 404:
        pytest.skip("public limiter already exhausted")
    assert r.status_code == 200 and r.json() == {"db_topology": "standalone", "transactions": False}
    assert "no-store" in r.headers.get("cache-control", "")
    assert requests.post(f"{PUBLIC}/api/v1/probe/facts", timeout=15).status_code == 404


# ---------------- JRN-14 openapi
def test_jrn14_public_openapi_has_no_probe_or_export():
    r = requests.get(f"{PUBLIC}/api/openapi.json", timeout=15)
    assert r.status_code == 200
    paths = list(r.json()["paths"])
    assert not [p for p in paths if p.startswith(("/api/v1/probe", "/api/v1/export"))], paths
    # Since Tribe 5 P0 product APIs are in the schema: exactly the baseline plus the declared in-schema routes.
    assert sorted(paths) == sorted({"/api/", "/api/status"} | {a.path for a in ADDED_ROUTES if a.in_schema}), paths


# ---------------- JRN-7 websocket via public preview host
def test_jrn7_ws_public(pdb):
    import websockets
    from websockets.exceptions import InvalidStatus

    async def go():
        tok = tokens.mint(pdb, 60)
        async with websockets.connect(WSS, additional_headers={H: tok}, open_timeout=20) as ws:
            await ws.send("ping:1")
            reply = await asyncio.wait_for(ws.recv(), 10)
        statuses = {}
        for label, hdr, url in (("none", {}, WSS), ("reused", {H: tok}, WSS),
                                ("unknown-path", {}, WSS.replace("/probe/ws", "/probe/nows"))):
            try:
                async with websockets.connect(url, additional_headers=hdr, open_timeout=20):
                    statuses[label] = "OPEN"
            except InvalidStatus as e:
                statuses[label] = e.response.status_code
        return reply, statuses
    reply, statuses = asyncio.run(go())
    assert reply == "pong:1"
    assert statuses == {"none": 403, "reused": 403, "unknown-path": 403}, statuses
    time.sleep(1)
    assert [e["event"] for e in pdb.ws_events.find()] == ["accepted", "disconnect_noticed"]


# ---------------- JRN-9 secret values never appear in evidence / run files
def _secret_values():
    vals = set()
    for env in (ENV, FRONT, MOBILE):
        for k, v in env.items():
            if v and len(v) >= 8 and not re.fullmatch(r"(true|false|\d+|\*)", v, re.I):
                vals.add(v)
                if "://" in v:
                    host = v.split("://", 1)[1].split("/")[0].split("@")[-1]  # host part
                    if not host.split(":")[0] in ("localhost", "127.0.0.1"):  # loopback host:port is not a secret
                        vals.add(host)
    return vals


def test_jrn9_no_secret_values_in_docs_or_runs():
    files = [p for p in (REPO / "docs").rglob("*") if p.is_file()] + \
        [Path(p) for p in glob.glob("/tmp/tester_runs/*.json")]
    hits = []
    vals = _secret_values()
    for f in files:
        t = f.read_text(errors="ignore")
        hits += [str(f.relative_to(REPO) if str(f).startswith(str(REPO)) else f) for v in vals if v in t]
    assert not hits, f"env value found in {sorted(set(hits))} (values not printed)"


# ---------------- JRN-3/8/10 matrix structure
MATRIX = (REPO / "docs/evidence/tribe/phase-003/capability-matrix.md").read_text()
MAIN = re.findall(r"^\| (U-\d\d) \| [^|]+ \| ([^|]+) \| [^|]+ \| ([^|]+) \| ([^|]+) \|$", MATRIX.split("## Capability")[0], re.M)


def test_jrn10_one_main_row_per_unknown():
    ids = [m[0] for m in MAIN]
    assert ids == [f"U-{i:02d}" for i in range(1, 23)], ids
    for _id, label, fb, _ev in MAIN:
        assert label.strip() in ("Observed", "Blocked", "Unknown: needs deploy or human check"), (_id, label)
        if label.strip() == "Blocked":
            assert re.search(r"decision 000[56]", fb), (_id, fb)


def test_jrn3_evidence_links_exist():
    base = REPO / "docs/evidence/tribe/phase-003"
    for _id, _l, _f, ev in MAIN:
        for run in re.findall(r"runs/run_[a-z0-9_]+\.json", ev):
            assert (base / run).is_file(), (_id, run)
    d = json.loads((base / re.findall(r"runs/run_[a-z0-9_]+\.json", MATRIX)[0]).read_text())
    caps = d["capabilities"]
    assert caps["U-02"]["server version and topology (preview)"]["label"] == "Observed"
    assert caps["U-01"]["multi-document transactions (preview)"]["label"] == "Blocked"


def test_jrn8_storage_rows_not_faked():
    rows = [line for line in MATRIX.splitlines() if line.startswith("| U-07 | ")]
    detail = {r.split("|")[2].strip(): r.split("|")[3].strip() for r in rows[1:]}
    assert detail["anonymous read denied (Emergent Object Storage)"] == "Observed"
    for k in ("private write (Emergent Object Storage)", "time-limited read grants (presigned URLs)",
              "read denied after delete; time to denial"):
        assert detail[k] == "Blocked", k


# ---------------- JRN-6 edge: stale relay vs entity the new holder has not claimed yet
def test_jrn6_stale_relay_cannot_move_new_entity(pdb):
    ob.setup(pdb)
    fa = ob.acquire(pdb, "RELAY_A", 0.05)
    time.sleep(0.08)
    fb = ob.acquire(pdb, "RELAY_B", 5)
    assert fb > fa
    eid = ob.write_state(pdb, "ENTITY_NEW_AFTER_HANDOVER", "ACTIVE")  # new entity: relay_fence 0
    stale = ob.relay_once(pdb, fa)
    print("stale relay on fresh entity:", stale, "outbox fence:", pdb.outbox.find_one({"_id": eid}))
    assert stale["moved"] == 0, f"stale relay (fence {fa}) moved an event while RELAY_B (fence {fb}) holds the lease"


# ---------------- JRN-13 limiter: right-most XFF key (iteration 3 fix)
def test_jrn13_limiter_rotating_spoofed_xff_is_limited(tc):
    """Client-prepended XFF entries are ignored; the right-most (proxy-appended) one is the key."""
    routes.facts_limiter.__init__()
    codes = [tc.get("/api/v1/probe/facts", headers={"x-forwarded-for": f"10.0.0.{i}, 203.0.113.7"}).status_code
             for i in range(15)]
    routes.facts_limiter.__init__()
    assert codes[:10] == [200] * 10 and all(c == 404 for c in codes[10:]), codes


def test_jrn13_limited_response_is_plain_404(tc):
    routes.facts_limiter.__init__()
    unknown = tc.get("/api/v1/probe/nope_xyz")
    for _ in range(10):
        tc.get("/api/v1/probe/facts", headers={"x-forwarded-for": "198.51.100.9"})
    r = tc.get("/api/v1/probe/facts", headers={"x-forwarded-for": "1.2.3.4, 198.51.100.9"})
    routes.facts_limiter.__init__()
    assert r.status_code == 404 and shape(r, strict=True) == shape(unknown, strict=True)


# ---------------- JRN-6 fencing after fix: stale relay, check_lease True and False
def _handover(pdb):
    ob.setup(pdb)
    pre = [ob.write_state(pdb, f"ENTITY_PRE_{i}", "ACTIVE") for i in range(3)]  # before A's grant
    fa = ob.acquire(pdb, "RELAY_A", 0.05)
    mid = [ob.write_state(pdb, f"ENTITY_MID_{i}", "ACTIVE") for i in range(3)]  # stamped with A's fence
    time.sleep(0.08)
    fb = ob.acquire(pdb, "RELAY_B", 5)
    new = ob.write_state(pdb, "ENTITY_NEW_AFTER_HANDOVER", "ACTIVE")
    return fa, fb, pre + mid + [new]


@pytest.mark.parametrize("check_lease", [True, False])
def test_jrn6_stale_relay_moves_nothing_after_fix(pdb, check_lease):
    fa, fb, ids = _handover(pdb)
    assert fb > fa
    stale = ob.relay_once(pdb, fa, check_lease=check_lease)
    assert stale["moved"] == 0, stale
    assert pdb.outbox.count_documents({"fence": fa}) == 0
    if check_lease:
        assert stale["lease_lost_stops"] == 1, stale
    else:
        assert stale["stale_rejected"] == 7, stale
    b = ob.relay_once(pdb, fb)
    assert b["moved"] == 7 and all(pdb.outbox.count_documents({"_id": e}) == 1 for e in ids)
    assert pdb.entities.count_documents({"pending_events.0": {"$exists": True}}) == 0


def test_jrn6_stale_relay_on_untouched_entity_written_again_after_clear(pdb):
    """Entity cleared by B (no pending) gets a new event later: write stamp must fence it."""
    fa, fb, _ = _handover(pdb)
    ob.relay_once(pdb, fb)
    eid = ob.write_state(pdb, "ENTITY_PRE_0", "CLOSED")
    stale = ob.relay_once(pdb, fa, check_lease=False)
    assert stale["moved"] == 0 and pdb.outbox.count_documents({"_id": eid}) == 0, stale


def test_jrn6_unfenced_control_is_not_blind(pdb):
    from modules.platform_probe import outbox_proof as op
    assert op.unfenced_control(pdb) > 0
    # the monkeypatch is restored
    assert ob.current_fence.__name__ == "current_fence" and ob.raise_fence_floor.__name__ == "raise_fence_floor"


def test_jrn6_two_relays_proof_reps(pdb):
    from modules.platform_probe import outbox_proof as op
    for rep in range(3):
        r = op.two_relays(pdb, rep)
        assert r["violations"] == 0 and r["stale_moved"] == 0 and r["stale_moves_concurrent"] == 0, r
        assert r["outbox_rows_with_stale_fence"] == 0 and r["paused_rejected"] == r["pending_at_takeover"] == 16, r


def test_jrn6_residual_claimed_before_grant_copy_after(pdb):
    """Probe (informational): A passes its lease check and claims an entity, then B is granted, then A copies.
    The outbox insert itself is not fenced, so A's rows land with A's fence; only the clear is rejected."""
    ob.setup(pdb)
    eid = ob.write_state(pdb, "ENTITY_RACE", "ACTIVE")
    fa = ob.acquire(pdb, "RELAY_A", 0.05)
    assert pdb.entities.update_one({"_id": "ENTITY_RACE", "relay_fence": {"$lte": fa}},
                                   {"$set": {"relay_fence": fa}}).matched_count == 1  # A's claim
    time.sleep(0.08)
    fb = ob.acquire(pdb, "RELAY_B", 5)
    pdb.outbox.insert_one({"_id": eid, "entity_id": "ENTITY_RACE", "fence": fa})  # A's copy step, as in relay_once
    cleared = pdb.entities.update_one({"_id": "ENTITY_RACE", "relay_fence": fa},
                                      {"$pull": {"pending_events": {"event_id": eid}}}).matched_count
    b = ob.relay_once(pdb, fb)
    print("residual: stale-fence outbox rows =", pdb.outbox.count_documents({"fence": fa}), "clear matched", cleared, b)
    assert cleared == 0 and b["duplicates"] == 1 and pdb.outbox.count_documents({"_id": eid}) == 1
