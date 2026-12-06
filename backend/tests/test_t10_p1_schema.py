"""Tribe 10 P1 · CS-151: ledger, registry, expand-only, no whole-document replacement, flag gate, baseline adoption.

REQ-1..REQ-7 and REQ-23 · JRN-1, JRN-2, JRN-4. Runs on the worker's own database (tests/worker_db.py).
"""
import asyncio
import dataclasses
from pathlib import Path

import pytest
from motor.motor_asyncio import AsyncIOMotorClient

from modules.identity import accounts, sessions
from modules.identity import migrations as ident_migs
from modules.platform_flags import cli as flags_cli
from modules.platform_flags import registry as flags_registry
from modules.platform_schema import gate, ledger, runner, startup
from modules.platform_schema.registry import SchemaRegistryError, check, discover
from modules.platform_schema.spec import Field, Migration
from modules.platform_schema.static import scan
from modules.identity.tests.support import ENV, ident  # noqa: F401
from tests.worker_db import worker_name

MODULES = Path(__file__).resolve().parents[1] / "modules"
# REQ-5 exemptions, each with its written reason (root ruling, Tribe 10 P1):
EXEMPT = {
    ("identity/email_otp.py", "identity_otp"):
        "a short-lived OTP record, deleted automatically at its expiry (TTL), written by a single writer and carrying "
        "no fields of mixed versions; a new code replaces the old one whole by design",
}


def _adb():
    return AsyncIOMotorClient(ENV["MONGO_URL"], tz_aware=True, maxPoolSize=2)


def _run(coro_fn):
    async def go():
        c = _adb()
        try:
            return await coro_fn(c[worker_name()])
        finally:
            c.close()
    return asyncio.run(go())


async def _app_start_indexes(d):
    accounts._INDEXED.discard(d.name)
    await accounts.ensure_indexes(d)
    await sessions.ensure_indexes(d)
    from modules.platform_api import idempotency  # Tribe 11 CS-157: the identity router's start-up also creates it
    await idempotency.ensure_indexes(d)
    from server import INDEXES
    for model in INDEXES["status_checks"]:
        await d.status_checks.create_indexes([model])


async def _all_indexes(d) -> dict:
    return {c: await d[c].index_information() for c in sorted(set(m.collection for m in discover()))}


def test_discovery_finds_every_declared_migration():
    ids = [m.id for m in discover()]
    assert len(ids) == len(set(ids)) and sum(1 for m in discover() if m.baseline) == 12  # Tribe 11: + api_idempotency TTL
    assert all(i.startswith(("identity.", "platform_schema.", "platform_api.", "platform_events.",
                             "platform_contracts.", "platform_storage.", "profile.", "relationships.", "safety.", "trust.")) for i in ids)  # T15 P2: + the export manifests index; T16 P1: + storage; T17 P1: + profile


def test_jrn1_baseline_adopted_never_rebuilt(ident):  # noqa: F811
    async def f(d):
        await _app_start_indexes(d)
        before = await _all_indexes(d)
        out = await runner.run(d)
        after = await _all_indexes(d)
        again = await runner.run(d)
        recs = await ledger.records(d)
        return before, out, after, again, recs
    before, out, after, again, recs = _run(f)
    built = {m.index.options["name"] for m in discover() if m.kind == "index" and not m.baseline}
    before, after = ({c: {n: v for n, v in ix.items() if n not in built} for c, ix in x.items()} for x in (before, after))
    new = {c: ix for c, ix in after.items() if not before.get(c) and ix}  # T13: a build may create its collection
    assert all(set(ix) == {"_id_"} for ix in new.values()), new
    after = {c: ix for c, ix in after.items() if c not in new}
    before = {c: ix for c, ix in before.items() if c in after or ix}
    assert before == after  # baselines: same names, keys, options and versions; nothing dropped or rebuilt
    assert [r["state"] for r in out] == ["completed"] * len(discover())
    assert sum(1 for r in out if r.get("adopted")) == 12  # every baseline adopted (Tribe 11: + api_idempotency TTL)
    assert again == []  # completed migrations are not re-run
    assert {r["_id"] for r in recs} == {m.id for m in discover()}
    for r in recs:
        assert r["attempt"] == 1 and set(r["counts"]) == set(ledger.COUNTS)
        assert r["notes"].get("rebuilt", False) is False


def test_jrn1_adoption_never_creates_a_missing_index(ident):  # noqa: F811
    async def f(d):
        await d.identity_sessions.drop()  # a fresh database: the app has not started here yet
        before = await _all_indexes(d)
        out = await runner.run(d, only="identity.0006_baseline_sessions_account_id")
        return before, out, await _all_indexes(d), await ledger.get(d, "identity.0006_baseline_sessions_account_id")
    before, out, after, rec = _run(f)
    assert before == after and out[0]["state"] == "planned" and out[0]["adopted"] is False
    assert "never built" in rec["notes"]["waiting"]


@pytest.mark.parametrize("bad, reason", [
    (dict(removes=("email",)), "it removes ['email']"),
    (dict(renames=(("email", "mail"),)), "it renames [['email', 'mail']]"),
    (dict(retypes=(Field("policy_epoch", "string"),)), "it changes the type of ['policy_epoch']"),
    (dict(adds=(Field("policy_epoch", "string"),)), "changes the type of policy_epoch from int to string"),
])
def test_jrn2_expand_only(bad, reason):
    m = Migration(id="identity.0010_bad_expand", kind="expand", collection="identity_accounts", description="x", **bad)
    with pytest.raises(SchemaRegistryError, match="an expand may only add fields") as e:
        check("identity", (m,), ident_migs.FIELDS, ident_migs.CURRENT)
    assert reason in str(e.value)


def test_jrn2_whole_document_replacement_refused_at_registry_check():
    src = "async def go(d):\n    await d.identity_accounts.replace_one({'_id': 1}, {'email': 'x'})\n"
    with pytest.raises(SchemaRegistryError, match=r"whole-document replacement at lines \[2\]"):
        check("identity", (), ident_migs.FIELDS, ident_migs.CURRENT, src)


def test_registry_id_owner_order_and_adapter_rules():
    def mk(i, **kw):
        return Migration(id=i, kind=kw.pop("kind", "expand"), collection=kw.pop("collection", "identity_accounts"),
                         description="x", **kw)
    cases = [((mk("identity.10_x"),), "must be <module>.<NNNN>_<slug>"),
             ((mk("flags.0010_x"),), "only module 'flags' may declare it"),
             ((mk("identity.0011_a"), mk("identity.0010_b")), "numbers must rise"),
             ((mk("identity.0010_x", v_to=2),), "beyond the read adapter"),
             ((mk("identity.0010_x", collection="flags_rules"),), "has no read adapter"),
             ((mk("identity.0010_x", kind="index"),), "names its index")]
    for migs, reason in cases:
        with pytest.raises(SchemaRegistryError, match=reason):
            check("identity", migs, ident_migs.FIELDS, ident_migs.CURRENT)
    check("identity", (mk("identity.0010_ok", adds=(Field("schema_v", "int", 0), Field("security_state", "string"))),),
          ident_migs.FIELDS, ident_migs.CURRENT)  # adding a new field, or re-declaring one with its own type, is fine


def test_req5_static_no_whole_document_replacement():
    found = []
    for path in sorted(MODULES.rglob("*.py")):
        rel = path.relative_to(MODULES).as_posix()
        if "/tests/" in f"/{rel}":
            continue
        lines = path.read_text().splitlines()
        for line, name in scan(path.read_text()):
            exempt = [k for k in EXEMPT if k[0] == rel and k[1] in lines[line - 1]]
            found.append((rel, line, name, bool(exempt)))
    assert [f for f in found if not f[3]] == [], "whole-document replacement without a written exemption"
    assert [(f[0], f[2]) for f in found] == [("identity/email_otp.py", "replace_one")]


def test_req3_read_adapter_missing_is_zero():
    assert ident_migs.read("identity_sessions", None) is None
    doc = {"_id": "ses_x", "device": "ios"}
    out = ident_migs.read("identity_sessions", doc)
    assert out["schema_v"] == 0 and out["device"] == "ios" and "schema_v" not in doc  # in memory only
    assert set(ident_migs.CURRENT) == set(ident_migs.COLLECTIONS)


def test_req1_fenced_attempts(ident):  # noqa: F811
    m = Migration(id="platform_schema.9000_fence_probe", kind="expand", collection="status_checks", description="x")

    async def f(d):
        await ledger.sync(d, (m,))
        a1 = await ledger.claim(d, m.id)
        twice = await ledger.claim(d, m.id)  # running: not claimable
        await d[ledger.COLL].update_one({"_id": m.id}, {"$set": {"state": "paused"}})
        a2 = await ledger.claim(d, m.id)
        stale = await ledger.advance(d, m.id, a1, checkpoint="k1", counts={"completed": 5})
        fresh = await ledger.advance(d, m.id, a2, checkpoint="k2", counts={"completed": 3})
        stale_finish = await ledger.finish(d, m.id, a1, "completed")
        return a1, twice, a2, stale, fresh, stale_finish, await ledger.get(d, m.id)
    a1, twice, a2, stale, fresh, stale_finish, rec = _run(f)
    assert (a1, twice, a2, stale, fresh, stale_finish) == (1, None, 2, False, True, False)
    assert rec["checkpoint"] == "k2" and rec["counts"]["completed"] == 3 and rec["state"] == "running"


def test_jrn4_flag_gate_on_only(ident, monkeypatch):  # noqa: F811
    d, _, _ = ident
    need = "platform_schema.9001_t10_gate_probe"
    monkeypatch.setitem(flags_registry.BY_KEY, "platform.flag_probe",
                        dataclasses.replace(flags_registry.BY_KEY["platform.flag_probe"], requires_migrations=(need,)))
    with pytest.raises(flags_cli.ChangeRefused, match=f"needs migrations completed here first: {need}"):
        flags_cli.set_rule(d, "platform.flag_probe", "environment", "preview", True, "tests", "gate")
    with pytest.raises(flags_cli.ChangeRefused, match=need):  # every scope that turns it on
        flags_cli.set_rule(d, "platform.flag_probe", "campus", "CAMPUS_T10", True, "tests", "gate", expires_in="1h")
    # never blocked: off, emergency-off, emergency-clear
    flags_cli.set_rule(d, "platform.flag_probe", "environment", "preview", False, "tests", "off is never gated")
    flags_cli.emergency(d, True, "tests", "never gated", key="platform.flag_probe")
    flags_cli.emergency(d, False, "tests", "never gated", key="platform.flag_probe")
    d[ledger.COLL].insert_one({"_id": need, "state": "running"})
    assert gate.unmet(d, "platform.flag_probe") == [need]
    d[ledger.COLL].update_one({"_id": need}, {"$set": {"state": "completed"}})
    assert gate.unmet(d, "platform.flag_probe") == []
    flags_cli.set_rule(d, "platform.flag_probe", "environment", "preview", True, "tests", "now completed")


def test_flags_registry_requires_migrations_shape():
    f = flags_registry.BY_KEY["platform.schema_runner"]
    assert f.default is False and f.requires_migrations == () and flags_registry.REGISTRY_VERSION >= 6  # 7 since Tribe 12 (fences)
    bad = dataclasses.replace(f, key="platform.bad_requires", requires_migrations=("not-an-id",))
    with pytest.raises(flags_registry.RegistryError, match="not <module>.<NNNN>_<slug>"):
        flags_registry.validate(flags_registry.ENTRIES + (bad,))


def test_req23_startup_runner_flag_and_lease(ident, monkeypatch):  # noqa: F811
    d, _, _ = ident
    monkeypatch.setenv("DB_NAME", worker_name())
    from modules.platform_flags import store

    def fresh():  # each asyncio.run is a new loop: the flags store's client must not carry over
        store.reset_cache()
        monkeypatch.setattr(store, "_client", None)
    fresh()
    assert asyncio.run(startup.start()) is None  # flag off: idle
    flags_cli.set_rule(d, "platform.schema_runner", "environment", "preview", True, "tests", "on in preview")

    async def f(db):
        fresh()
        await _app_start_indexes(db)
        held = await startup.acquire(db, "other-runner")
        blocked = await startup.start()  # another live runner holds the lease
        await startup.release(db, "other-runner")
        return held, blocked
    held, blocked = _run(f)
    assert held is True and blocked is None
    fresh()
    out = asyncio.run(startup.start())
    assert out is not None and [r["state"] for r in out] == ["completed"] * len(discover())
    fresh()
