"""Registered harness checks and the run context.

Every check is an async function that returns a short detail (passed) or raises:
AssertionError -> "test failure", ExpectedDenial -> "expected denial",
MissingAccess -> "missing access", anything else -> "unknown behaviour".
Details never contain values, URLs or database names.
"""
from __future__ import annotations

import logging
import json
import os
import re
import subprocess
import sys
import types
import uuid
from datetime import datetime
from pathlib import Path

import httpx
from dotenv import dotenv_values
from pymongo import MongoClient
from pymongo.errors import DuplicateKeyError

from core import BACKEND, REPO, Check, ExpectedDenial, MissingAccess
from modules.platform_evidence import fixtures as fx
from modules.platform_evidence.history import HISTORY_BASE
from modules.platform_evidence import hygiene
from modules.platform_probe.harness_checks import PROBE_CHECKS, PROBE_FINAL_CHECKS  # Tribe 3 probes (decision 0004)

BASELINE_COMMIT = HISTORY_BASE  # D-105: the Tribe 1 baseline e1070db is history only after the fork
HARNESS_DB_PREFIX = "tribe_harness_"
_HARNESS_DB_RE = re.compile(r"tribe_harness_[a-z0-9_]{1,48}")
SYSTEM_DBS = {"admin", "config", "local"}
# Routes added since baseline are declared once in added_routes.py (Tribe 5 P0); nothing is hard-coded here.
from added_routes import ADDED_ROUTES, declared_pairs, duplicates  # noqa: E402

HIDDEN_PATHS = {a.path for a in ADDED_ROUTES if not a.in_schema}
# D-106: the Tribe 1 baseline is a committed snapshot (routes cite route-matrix.md §2; schema shapes frozen at
# HISTORY_BASE), not a git read: e1070db is history only after the fork.
BASELINE_T1 = Path(__file__).with_name("baseline_t1.json")
SCHEMA_PATHS = {a.path for a in ADDED_ROUTES if a.in_schema}
WRITE = ("synthetic-write",)


def harness_db_name(name: str) -> str:
    """The only door to a writable database: refuse anything that is not tribe_harness_*."""
    if not _HARNESS_DB_RE.fullmatch(name or ""):
        raise PermissionError("refused: not a tribe_harness_* database")
    return name


def _git_show(commit: str, path: str) -> str:
    out = subprocess.run(["git", "-C", str(REPO), "show", f"{commit}:{path}"], capture_output=True, text=True)
    if out.returncode != 0:
        raise MissingAccess(f"baseline source not readable from git ({path})")
    return out.stdout


def load_app(name: str, source: str) -> types.ModuleType:
    """Load a server.py source in-process. Startup hooks (index builds) do not run under ASGITransport."""
    mod = types.ModuleType(name)
    mod.__file__ = str(BACKEND / "server.py")  # so its load_dotenv finds backend/.env
    sys.modules[name] = mod
    exec(compile(source, f"<{name}>", "exec"), mod.__dict__)
    return mod


def asgi(mod) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=mod.app), base_url="http://harness.invalid")


def confinement_snapshot(client: MongoClient) -> dict:
    """Write counters (insert/update/remove) per namespace from `top`, plus database names. Read-only."""
    writes = {}
    for ns, v in client.admin.command("top")["totals"].items():
        if not isinstance(v, dict) or ns.split(".", 1)[0] in SYSTEM_DBS:
            continue
        writes[ns] = (v["insert"]["count"], v["update"]["count"], v["remove"]["count"])
    return {"dbs": sorted(client.list_database_names()), "writes": writes}


class Context:
    def __init__(self, profile: str, run_id: str, break_control: bool = False):
        self.profile = profile
        self.run_id = run_id
        self.break_control = break_control
        self.env = dotenv_values(BACKEND / ".env")
        self.harness_db: str | None = None
        self.harness_created = False
        self.harness_dropped = False
        self.extra: dict = {}

    async def open(self) -> None:
        self.mongo = MongoClient(self.env["MONGO_URL"], serverSelectionTimeoutMS=5000)
        self.before = confinement_snapshot(self.mongo)
        if self.profile in WRITE:
            self.harness_db = harness_db_name(HARNESS_DB_PREFIX + self.run_id.removeprefix("run_"))
            os.environ["DB_NAME"] = self.harness_db  # both app copies below bind to the throwaway database
        self.current = load_app("harness_current_server", (BACKEND / "server.py").read_text())
        self.baseline = load_app("harness_baseline_server", _git_show(BASELINE_COMMIT, "backend/server.py"))
        logging.getLogger("httpx").setLevel(logging.WARNING)  # request logs would print the public host

    async def close(self) -> None:
        for mod in (getattr(self, "current", None), getattr(self, "baseline", None)):
            if mod is not None:
                mod.client.close()
        if self.harness_db:
            name = harness_db_name(self.harness_db)
            self.pre_drop = confinement_snapshot(self.mongo)
            self.harness_created = name in self.mongo.list_database_names()
            self.mongo.drop_database(name)
            self.harness_dropped = name not in self.mongo.list_database_names()

    def extra_record(self) -> dict:
        rec = dict(self.extra)
        if self.harness_db:
            rec["synthetic_db"] = {"name": self.harness_db, "created": self.harness_created,
                                   "dropped": self.harness_dropped}
        return rec


# ---------------------------------------------------------------- control
async def control_deliberate_wrong_assertion(ctx):
    expected = 2 if ctx.break_control else 3
    assert 1 + 1 == expected, "deliberate wrong assertion 1 + 1 == 3 (this failure is the control)"
    return "control passed: only allowed with --self-test-break-control"


# ---------------------------------------------------------------- API (P0 + baseline parity)
async def api_openapi_served_under_api(ctx):
    async with asgi(ctx.current) as c:
        r = await c.get("/api/openapi.json")
        root = await c.get("/openapi.json")
    assert r.status_code == 200, f"/api/openapi.json returned {r.status_code}"
    assert r.headers["content-type"].startswith("application/json"), "not JSON"
    doc = r.json()
    assert doc.get("openapi", "").startswith("3."), "no openapi version field"
    assert {"/api/", "/api/status"} <= set(doc["paths"]), "baseline paths missing from schema"
    assert not HIDDEN_PATHS & set(doc["paths"]), "routes declared out-of-schema leaked into the schema"
    assert root.status_code == 200 and root.json() == doc, "/api/openapi.json differs from /openapi.json"
    return f"200 JSON, OpenAPI {doc['openapi']}, {len(doc['paths'])} paths, identical to /openapi.json"


async def api_docs_served_under_api(ctx):
    async with asgi(ctx.current) as c:
        r = await c.get("/api/docs")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/html"), f"/api/docs {r.status_code}"
    assert "/api/openapi.json" in r.text, "Swagger UI does not point at /api/openapi.json"
    return "200 HTML, Swagger UI bound to /api/openapi.json"


async def api_openapi_public(ctx):
    base = os.environ.get("HARNESS_PUBLIC_BASE_URL") or dotenv_values(REPO / "mobile" / ".env").get(
        "EXPO_PUBLIC_BACKEND_URL")
    if not base:
        raise MissingAccess("no public base URL configured")
    try:
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.get(base.rstrip("/") + "/api/openapi.json")
    except httpx.HTTPError as e:
        raise MissingAccess(f"public URL unreachable ({type(e).__name__})") from None
    assert r.status_code == 200, f"public /api/openapi.json returned {r.status_code}"
    assert {"/api/", "/api/status"} <= set(r.json()["paths"]), "public schema lacks baseline paths"
    return "public ingress: 200 JSON with /api/ and /api/status"


def _route_table(mod) -> set[tuple[str, str]]:
    return {(r.path, m) for r in mod.app.routes  # WebSocket routes count too (method "WS"), Tribe 3 P3
            for m in sorted(getattr(r, "methods", None) or ({"WS"} if "WebSocket" in type(r).__name__ else ()))}


def baseline_t1() -> dict:
    return json.loads(BASELINE_T1.read_text())


def _baseline_pairs() -> set:
    return {(r["path"], r["method"]) for r in baseline_t1()["routes"]}


async def api_baseline_route_table_preserved(ctx):
    base, cur = _baseline_pairs(), _route_table(ctx.current)
    missing = base - cur
    assert not missing, f"baseline routes missing: {sorted(missing)}"
    assert not duplicates(), f"routes declared more than once in added_routes.py: {duplicates()}"
    added, declared = cur - base, declared_pairs()
    undeclared, absent = sorted(added - declared), sorted(declared - cur)
    assert not undeclared, f"undeclared routes (add them to added_routes.py): {undeclared}"
    assert not absent, f"declared routes missing from the app: {absent}"
    in_base = sorted(declared & base)  # D-106: the second half of the old `declared - added`, kept as its own check
    assert not in_base, f"declared routes already in the baseline: {in_base}"
    return f"{len(base)} baseline route/method pairs kept; {len(ADDED_ROUTES)} added routes, each declared once"


def _canon(obj) -> str:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"))


async def api_baseline_schema_unchanged(ctx):
    """Baseline paths and baseline component schemas are byte-identical; extra schema paths are exactly the
    routes declared in_schema=True in added_routes.py."""
    # Tribe 12 REQ-9: the one documented change to baseline paths is the 422 schema (now the RFC 9457 problem); the
    # D-106 snapshot holds the shapes with that change already applied
    base, cur = baseline_t1()["schema"], ctx.current.app.openapi()
    changed = [p for p, item in base["paths"].items() if _canon(cur["paths"].get(p)) != _canon(item)]
    assert not changed, f"baseline schema paths changed: {changed}"
    bcomp, ccomp = base.get("components", {}).get("schemas", {}), cur.get("components", {}).get("schemas", {})
    comp_changed = [k for k, v in bcomp.items() if _canon(ccomp.get(k)) != _canon(v)]
    assert not comp_changed, f"baseline component schemas changed: {comp_changed}"
    extra = set(cur["paths"]) - set(base["paths"])
    assert extra == SCHEMA_PATHS, f"schema paths not matching declarations: extra {sorted(extra - SCHEMA_PATHS)}, missing {sorted(SCHEMA_PATHS - extra)}"
    return f"{len(base['paths'])} baseline paths byte-identical; {len(extra)} declared product paths in schema"


async def api_root_parity(ctx):
    async with asgi(ctx.baseline) as b, asgi(ctx.current) as c:
        rb, rc = await b.get("/api/"), await c.get("/api/")
    assert (rb.status_code, rb.json()) == (rc.status_code, rc.json()), "GET /api/ differs from baseline"
    return f"GET /api/ {rc.status_code}, body identical to baseline"


async def api_status_list_parity(ctx):
    async with asgi(ctx.baseline) as b, asgi(ctx.current) as c:
        rb, rc = await b.get("/api/status?limit=1"), await c.get("/api/status?limit=1")
    assert rb.status_code == rc.status_code == 200, f"GET /api/status {rb.status_code}/{rc.status_code}"
    assert rb.json() == rc.json(), "GET /api/status body differs from baseline"
    return f"GET /api/status 200, {len(rc.json())} item(s), identical to baseline ({'throwaway database' if ctx.harness_db else 'application database, read only'})"


async def api_unknown_route_denied(ctx):
    async with asgi(ctx.current) as c:
        r = await c.get("/api/harness-route-that-does-not-exist")
    canonical = {"type": "about:blank", "title": "Not Found", "status": 404, "instance": "/api/harness-route-that-does-not-exist"}
    assert r.status_code == 404 and r.json() == canonical, f"unknown route returned {r.status_code}"  # T8-C2 (D-33)
    assert r.headers.get("content-type") == "application/problem+json", "unknown route is not problem+json"
    raise ExpectedDenial("unknown /api route -> canonical RFC 9457 404")


# ---------------------------------------------------------------- synthetic write guard and parity
async def synthetic_guard_refuses_non_harness_db(ctx):
    app_db = ctx.env.get("DB_NAME") or ""
    try:
        harness_db_name(app_db)
    except PermissionError:
        raise ExpectedDenial("write guard refused the application database name") from None
    raise AssertionError("write guard accepted a non-harness database name")


async def synthetic_status_post_parity(ctx):
    for mod in (ctx.baseline, ctx.current):
        assert mod.db.name == ctx.harness_db, "app copy is not bound to the throwaway database"
    keys = {"id", "client_name", "timestamp"}
    made = {}
    async with asgi(ctx.baseline) as b, asgi(ctx.current) as c:
        for label, cl in (("baseline", b), ("current", c)):
            r = await cl.post("/api/status", json={"client_name": f"HARNESS_SYNTHETIC_{label.upper()}_001"})
            assert r.status_code == 200, f"{label} POST /api/status {r.status_code}"
            body = r.json()
            assert set(body) == keys, f"{label} POST shape {sorted(body)}"
            uuid.UUID(body["id"])
            datetime.fromisoformat(body["timestamp"].replace("Z", "+00:00"))
            made[label] = body["id"]
        bad = await c.post("/api/status", json={})
        bad_b = await b.post("/api/status", json={})
        assert bad.status_code == bad_b.status_code == 422, "invalid body not rejected the same way"
        lb, lc = (await b.get("/api/status?limit=5")).json(), (await c.get("/api/status?limit=5")).json()
    assert lb == lc, "GET /api/status differs between baseline and current"
    assert {d["id"] for d in lc} >= set(made.values()), "created records not listed"
    assert all(set(d) == keys for d in lc), "list item shape changed"
    return "POST 200 same shape on baseline and current; invalid body 422 on both; GET lists both, identical"


# ---------------------------------------------------------------- synthetic fixtures (P2)
FIXTURE_SEED, OTHER_SEED = 42, 7


async def fixtures_deterministic_by_seed(ctx):
    h1, h2 = fx.fixture_hash(fx.generate(FIXTURE_SEED)), fx.fixture_hash(fx.generate(FIXTURE_SEED))
    ctx.extra["fixture"] = {"version": fx.FIXTURE_VERSION, "seed": FIXTURE_SEED, "sha256": h1}
    assert h1 == h2, "same seed gave different fixture hashes"
    return f"seed {FIXTURE_SEED} twice -> one SHA-256"


async def fixtures_seed_changes_hash(ctx):
    other = fx.fixture_hash(fx.generate(OTHER_SEED))
    ctx.extra.setdefault("fixture", {})["other_seed"] = {"seed": OTHER_SEED, "sha256": other}
    assert other != fx.fixture_hash(fx.generate(FIXTURE_SEED)), "different seeds gave the same hash"
    return f"seed {OTHER_SEED} -> different SHA-256"


async def fixtures_shape(ctx):
    errs = fx.validate(fx.generate(FIXTURE_SEED))
    assert not errs, "; ".join(errs)
    return "3 campuses (incl. one-word trap), TRIBE_01..TRIBE_12, 13 role-labelled actors"


async def fixtures_content_neutral(ctx):
    text = fx.canonical(fx.generate(FIXTURE_SEED)).decode()
    assert "@" not in text, "fixture contains an @"
    assert not re.search(r"\d{7,}", re.sub(r'"fixture_uid":"[0-9a-f]{12}"', "", text)), "phone/ID-like digits"
    bad = [v for v in re.findall(r'"([^"]*)"', text) if not re.fullmatch(r"[A-Za-z0-9_ ().,-]*", v)]
    assert not bad, f"{len(bad)} value(s) outside the neutral marker alphabet"
    kinds = sorted({k for k, _ in hygiene.find(text)})
    assert not kinds, f"hygiene patterns matched fixture output: {kinds}"
    return "markers only: no @, no long digit runs, neutral alphabet, 0 hygiene hits"


async def synthetic_fixture_load_roundtrip(ctx):
    db = ctx.mongo[harness_db_name(ctx.harness_db)]
    f = fx.generate(FIXTURE_SEED)
    for coll in ("campuses", "tribes", "actors"):
        db[coll].create_index("id", unique=True)
        db[coll].insert_many([dict(d) for d in f[coll]])
        got = [{k: v for k, v in d.items() if k != "_id"} for d in db[coll].find({}).sort("id", 1)]
        assert got == sorted(f[coll], key=lambda d: d["id"]), f"{coll} read-back differs"
    try:
        db.tribes.insert_one({"id": "TRIBE_01"})
    except DuplicateKeyError:
        pass
    else:
        raise AssertionError("a duplicate TRIBE_01 was accepted")
    counts = {c: db[c].count_documents({}) for c in ("campuses", "tribes", "actors")}
    assert counts == {"campuses": 3, "tribes": 12, "actors": 13}, f"counts {counts}"
    return "loaded 3/12/13 into the throwaway database, read back equal, duplicate TRIBE_01 rejected"


# ---------------------------------------------------------------- evidence hygiene (P3)
async def hygiene_self_test(ctx):
    r = hygiene.self_test()
    ctx.extra["hygiene_self_test"] = {k: r[k] for k in ("result", "planted", "detected", "values_echoed",
                                                         "clean_control_hits")}
    assert r["result"] == "passed", f"hygiene self-test: detected {r['detected']}/{r['planted']}, " \
                                    f"echoed {r['values_echoed']}, clean-control hits {r['clean_control_hits']}"
    return f"planted {r['planted']} fake values, detected {r['detected']}, echoed 0, clean control 0 hits"


# ---------------------------------------------------------------- final checks (after clean-up)
async def db_writes_confined(ctx):
    after = confinement_snapshot(ctx.mongo)
    before = ctx.before

    def harness(ns_or_db: str) -> bool:  # throwaway databases: harness and Tribe 3 probes
        return ns_or_db.split(".", 1)[0].startswith((HARNESS_DB_PREFIX, "tribe_probe_"))

    keys = set(before["writes"]) | set(after["writes"])
    changed = sorted(ns for ns in keys if before["writes"].get(ns, (0, 0, 0)) != after["writes"].get(ns, (0, 0, 0)))
    if ctx.profile in WRITE:
        outside = [ns for ns in changed if not harness(ns)]
        assert not outside, f"{len(outside)} namespace(s) outside tribe_harness_*/tribe_probe_* written"
        assert [d for d in before["dbs"] if not harness(d)] == [d for d in after["dbs"] if not harness(d)], \
            "database list outside tribe_harness_*/tribe_probe_* changed"
        pre = ctx.pre_drop["writes"]
        written = sorted(ns for ns in pre if harness(ns) and pre[ns] != before["writes"].get(ns, (0, 0, 0)))
        return f"0 writes outside tribe_harness_*/tribe_probe_*; {len(written)} throwaway namespace(s) written"
    assert not changed, (f"{len(changed)} namespace(s) written during a read-only run; MongoDB top counts writes from"
                         " every client, so run read-only proofs against a quiet database")
    assert before["dbs"] == after["dbs"], "database list changed during a read-only run"
    return f"0 insert/update/remove across {len(keys)} namespace(s); database list unchanged"


async def synthetic_throwaway_db_dropped(ctx):
    assert ctx.harness_created, "throwaway database was never created (nothing was written)"
    assert ctx.harness_dropped and ctx.harness_db not in ctx.mongo.list_database_names(), "throwaway db still exists"
    return "throwaway tribe_harness_* database created, then dropped"


CHECKS = [
    Check("control.deliberate_wrong_assertion", control_deliberate_wrong_assertion),
    Check("api.openapi_served_under_api", api_openapi_served_under_api),
    Check("api.docs_served_under_api", api_docs_served_under_api),
    Check("api.openapi_public", api_openapi_public),
    Check("api.baseline_route_table_preserved", api_baseline_route_table_preserved),
    Check("api.baseline_schema_unchanged", api_baseline_schema_unchanged),
    Check("api.root_parity", api_root_parity),
    Check("api.status_list_parity", api_status_list_parity),
    Check("api.unknown_route_denied", api_unknown_route_denied),
    Check("synthetic.guard_refuses_non_harness_db", synthetic_guard_refuses_non_harness_db),
    Check("synthetic.status_post_parity", synthetic_status_post_parity, WRITE),
    Check("fixtures.deterministic_by_seed", fixtures_deterministic_by_seed),
    Check("fixtures.seed_changes_hash", fixtures_seed_changes_hash),
    Check("fixtures.shape", fixtures_shape),
    Check("fixtures.content_neutral", fixtures_content_neutral),
    Check("synthetic.fixture_load_roundtrip", synthetic_fixture_load_roundtrip, WRITE),
    Check("hygiene.self_test", hygiene_self_test),
    *PROBE_CHECKS,
]
FINAL_CHECKS = [
    *PROBE_FINAL_CHECKS,
    Check("db.writes_confined", db_writes_confined),
    Check("synthetic.throwaway_db_dropped", synthetic_throwaway_db_dropped, WRITE),
]


def evidence_hygiene(run_file) -> dict:
    """Scan all of docs/evidence (incl. this run file) and docs/decisions. Hits name file, line, kind; never values."""
    roots = list(hygiene.DEFAULT_ROOTS)
    if not any(Path(run_file).resolve().is_relative_to(r) for r in roots):
        roots.append(Path(run_file))  # --runs-dir outside the repo: still scan this run's own file
    return hygiene.scan(roots)
