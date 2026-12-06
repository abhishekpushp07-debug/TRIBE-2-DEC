"""T10-A row 1 · JRN-1 + JRN-2 / REQ-1..5, REQ-7: ledger, registry, expand-only, static replace scan."""
import asyncio
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, "/app/backend/e1_tests")
import t10  # noqa: E402
from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402

from modules.platform_schema.registry import SchemaRegistryError, check, discover  # noqa: E402
from modules.platform_schema.spec import Field, Migration  # noqa: E402
from modules.platform_schema.static import scan  # noqa: E402
from shared_mongo import client as shared_client  # noqa: E402  T15-R2: no client per call

CLI = [t10.PY, "-m", "modules.platform_schema.cli"]
MODULES = Path("/app/backend/modules")


def cli(*a):
    r = subprocess.run(CLI + list(a), cwd="/app/backend", capture_output=True, text=True, timeout=120)
    return r.returncode, r.stdout, r.stderr


def _indexes(db_name, colls):
    async def go():
        c = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=2)
        try:
            d = c[db_name]
            return {k: {n: {x: y for x, y in v.items() if x != "ns"} for n, v in (await d[k].index_information()).items()}
                    for k in colls}
        finally:
            c.close()
    return asyncio.run(go())


def test_cli_status_plan_verify_ledger():
    rc, out, err = cli("status")
    assert rc == 0, err
    st = json.loads(out)
    ids = {r["id"]: r for r in st}
    assert len(st) == 48 and sum(1 for m in discover() if m.baseline) == 12  # T21 P3 adds trust.0003/0004; T11 adds platform_api.0001_baseline_idempotency_ttl; T18 P1 adds relationships.0001/0002; T13 adds identity.0013, platform_events.0001/0002, T14 0003, T15 platform_contracts.0001, 0002, T16 P1 platform_storage.0001, 0002, T16 P4 0003, T17 P1 profile.0001, P2 0002, T18 P3b-2 profile.0003, T19 P1 safety.0001-0003, P2 0004-0005, P3a-1 0006, P3a-2 0007, P3a-R1 0008, T20 P2a2-1 0009-0012 (not baselines)
    for r in st:
        assert {"kind", "owner", "state", "counts"} <= set(r)
        assert r["state"] == "completed", r
    bf = ids["identity.0011_backfill_accounts_v1"]
    assert bf["kind"] == "backfill" and bf["owner"] == "identity" and bf["counts"]["offered"] > 0
    print("STATUS", {k: (v["kind"], v["owner"], v["state"]) for k, v in ids.items()}, bf["counts"])
    rc, out, _ = cli("plan")
    assert rc == 0 and json.loads(out) == []
    rc, out, _ = cli("verify")
    assert rc == 0 and all(x["verified"] for x in json.loads(out))


def test_baselines_identical_to_app_start_and_not_rebuilt():
    """Index specs on preview == what the app's own startup code creates on an empty scratch DB; running the
    startup code again on preview (what a reload does) changes nothing; baselines were adopted (never built)."""
    from pymongo import MongoClient
    from modules.identity import accounts, sessions
    base = [m for m in discover() if m.baseline]
    colls = sorted({m.collection for m in base})
    built = {m.index.options["name"] for m in discover() if m.kind == "index" and not m.baseline}
    before = _indexes(os.environ["DB_NAME"], colls)
    scratch = "tscheck_t10_idx"

    async def startup(db_name):
        c = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=2)
        try:
            d = c[db_name]
            accounts._INDEXED.discard(d.name)
            await accounts.ensure_indexes(d)
            await sessions.ensure_indexes(d)
            from modules.platform_api import idempotency as _idem  # T11 baseline
            await _idem.ensure_indexes(d)
            from pymongo import ASCENDING, DESCENDING, IndexModel  # server.INDEXES, copied verbatim
            for model in [IndexModel([("id", ASCENDING)], name="id", unique=True),
                          IndexModel([("timestamp", DESCENDING)], name="timestamp_desc")]:
                await d.status_checks.create_indexes([model])
        finally:
            c.close()
    try:
        asyncio.run(startup(scratch))
        fresh = _indexes(scratch, colls)
    finally:
        shared_client().drop_database(scratch)
    prev = {c: {n: v for n, v in ix.items() if n not in built} for c, ix in before.items()}
    assert json.dumps(prev, sort_keys=True, default=str) == json.dumps(fresh, sort_keys=True, default=str)
    asyncio.run(startup(os.environ["DB_NAME"]))  # the app-start path a reload runs
    assert _indexes(os.environ["DB_NAME"], colls) == before
    led = shared_client(True)[os.environ["DB_NAME"]].schema_migrations
    for m in base:
        r = led.find_one({"_id": m.id})
        assert r["notes"].get("adopted") is True and r["notes"].get("rebuilt") is False, r["_id"]
    print("INDEX_SPECS_EQUAL", {c: sorted(v) for c, v in fresh.items()})


def _exp(**kw):
    return Migration(id="tscheck.0001_bad", kind="expand", collection="tscheck_c", description="x", **kw)


@pytest.mark.parametrize("kw,needle", [
    ({"renames": (("email", "mail"),)}, "renames"),
    ({"removes": ("email",)}, "removes"),
    ({"retypes": (Field("email", "int"),)}, "changes the type"),
    ({"adds": (Field("email", "int"),)}, "changes the type of email from string to int"),
])
def test_expand_rename_remove_retype_refused(kw, needle):
    with pytest.raises(SchemaRegistryError) as e:
        check("tscheck", (_exp(**kw),), {"tscheck_c": {"email": "string"}}, {"tscheck_c": 0})
    assert needle in str(e.value)
    print("REFUSED", e.value)


def test_registry_refuses_replace_in_migrations_source():
    src = "async def f(d):\n    await d.x.replace_one({}, {})\n"
    with pytest.raises(SchemaRegistryError, match="whole-document replacement"):
        check("tscheck", (), {}, {}, src)


def test_static_scan_only_documented_exemption():
    t = Path("/app/backend/tests/test_t10_p1_schema.py").read_text()
    assert '("identity/email_otp.py", "identity_otp")' in t and "TTL" in t  # exemption with its written reason
    assert scan("x.find_one_and_replace({}, {})\n") and scan("ReplaceOne({}, {})\n")
    hits = []
    for p in MODULES.rglob("*.py"):
        if "tests" in p.parts:
            continue
        for line, name in scan(p.read_text()):
            hits.append((str(p.relative_to(MODULES)), line, name))
    unexempt = [h for h in hits if not (h[0] == "identity/email_otp.py" and
                re.search(r"identity_otp\.replace_one", (MODULES / h[0]).read_text().splitlines()[h[1] - 1]))]
    print("SCAN_HITS", hits)
    assert unexempt == [], unexempt
