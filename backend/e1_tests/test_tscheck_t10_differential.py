"""T10-C JRN-10 / REQ-18, REQ-20: old vs current reads on a fixture set (known + 5 unknown enum values), then the same
reads in-process via the read adapters on a mongodump/mongorestore copy (scratch DB, <= 2 collections at a time)."""
import os
import secrets
import subprocess
from datetime import datetime, timedelta, timezone

import pytest
from motor.motor_asyncio import AsyncIOMotorClient

import devhelp
import t10c as X
from modules.identity import accounts, sessions
from modules.identity.security import is_locked
from modules.platform_schema import enums
from shared_mongo import client as shared_client  # noqa: E402  T15-R2: no client per call

pytestmark = pytest.mark.skipif(not X.old_up(), reason="old binary not running on :8003")
SCRATCH = "tscheck_t10c_restore"
RESTRICT = {"/me": lambda s: s}  # placeholder


def build():
    """Returns fixtures: name -> dict(aid, sid, tok, email)."""
    fx = {}
    for name in ("known_active", "known_locked", "unk_security", "unk_age", "unk_device", "unk_provider", "unk_token"):
        aid, [(sid, tok)] = devhelp.make_account(f"diff{name[:7]}", ["web" if name == "known_active" else "ios"])
        fx[name] = {"aid": aid, "sid": sid, "tok": tok, "email": X.acc_doc(aid)["email"]}
    X.cli("lock", "--account", fx["known_locked"]["aid"], "--reason", "owner_request")
    now = datetime.now(timezone.utc)

    async def mutate(d):
        await d.identity_accounts.update_one({"_id": fx["unk_security"]["aid"]}, {"$set": {"security_state": "SUSPENDED"}})
        await d.identity_accounts.update_one({"_id": fx["unk_age"]["aid"]}, {"$set": {"age_state": "teen_verified"}})
        await d.identity_sessions.update_one({"_id": fx["unk_device"]["sid"]}, {"$set": {"device": "watch"}})
        e = fx["unk_provider"]["email"]
        await d.identity_identities.insert_one({"_id": f"apple:tscheck-{fx['unk_provider']['aid']}", "provider": "apple",
                                                "subject": f"tscheck-{e}", "email": None,
                                                "account_id": fx["unk_provider"]["aid"], "created_at": now})
        magic = secrets.token_urlsafe(32)
        await d.identity_tokens.insert_one({"_id": sessions.tdigest(magic), "kind": "magic", "account_id": fx["unk_token"]["aid"],
                                            "session_id": fx["unk_token"]["sid"], "issued_at": now,
                                            "expires_at": now + timedelta(minutes=15)})
        fx["unk_token"]["magic"] = magic
    devhelp.run(mutate)
    return fx


def http_reads(side, fx):
    out = {}
    for name, f in fx.items():
        me = X.call(side, "GET", "/auth/me", f.get("magic", f["tok"]))
        o = {"me": me.status_code}
        if me.status_code == 200:
            o["age_state"] = me.json()["account"]["age_state"]
            dv = X.call(side, "GET", "/auth/devices", f["tok"])
            o["devices"] = (dv.status_code, sorted(d["device"] for d in dv.json()["devices"]) if dv.status_code == 200 else None)
            mt = X.call(side, "GET", "/auth/methods", f["tok"])
            o["methods"] = (mt.status_code, len(mt.json().get("methods", [])) if mt.status_code == 200 else None)
        out[name] = o
    # unknown provider on a sign-in ticket
    t = X.session(side, X.ticket(fx["unk_provider"]["email"], provider="apple"))
    out["ticket_unknown_provider"] = {"session": t.status_code}
    return out


def restrictive(old, new):
    """True when new is equal or more restrictive than old for one fixture."""
    if old == new:
        return True
    if new["me"] in (401, 403) and old["me"] == 200:
        return True
    if old["me"] == new["me"] == 200 and old.get("age_state") not in enums.REGISTRY["age_state"].values \
            and new.get("age_state") == "AGE_UNCONFIRMED":
        return {k: v for k, v in old.items() if k != "age_state"} == {k: v for k, v in new.items() if k != "age_state"}
    if old["me"] == new["me"] == 200 and old.get("devices") != new.get("devices"):
        return sorted(x if x in enums.REGISTRY["device"].values else "unknown" for x in old["devices"][1] or []) == new["devices"][1]
    return False


def adapter_reads(d, fx):
    async def go():
        out = {}
        for name, f in fx.items():
            acc = await d.identity_accounts.find_one({"_id": f["aid"]})
            ses = await d.identity_sessions.find_one({"_id": f["sid"]})
            out[name] = {"locked": is_locked(acc) if acc else None,
                         "age": accounts.Account.from_mongo(acc).age_state if acc else None,
                         "device": enums.read("device", ses["device"]) if ses else None}
        return out
    return go()


def adapter_reads_b(d, fx):
    async def go():
        out = {}
        for name, f in fx.items():
            ids = [enums.read("provider", i["provider"]) async for i in d.identity_identities.find({"account_id": f["aid"]})]
            toks = [enums.read("token_kind", t["kind"]) async for t in d.identity_tokens.find({"session_id": f["sid"]})]
            out[name] = {"providers": sorted(ids), "kinds": sorted(str(k) for k in toks)}
        return out
    return go()


def run_on(dbname, fn, fx):
    async def go():
        c = AsyncIOMotorClient(os.environ["MONGO_URL"], tz_aware=True, maxPoolSize=2)
        try:
            return await fn(c[dbname], fx)
        finally:
            c.close()
    import asyncio
    return asyncio.run(go())


def dump_restore(colls, query_by, fx):
    uri, src = os.environ["MONGO_URL"], accounts.db_name()
    for coll in colls:
        ids = [f[query_by[coll]] for f in fx.values()]
        q = '{"%s": {"$in": %s}}' % ("_id" if query_by[coll] in ("aid", "sid") and coll in ("identity_accounts", "identity_sessions")
                                    else ("account_id" if query_by[coll] == "aid" else "session_id"), str(ids).replace("'", '"'))
        p = subprocess.run(["mongodump", f"--uri={uri}", f"--db={src}", f"--collection={coll}", f"--query={q}",
                            f"--out=/tmp/tscheck_t10c_dump"], capture_output=True, text=True)
        assert p.returncode == 0, p.stderr[-300:]
        p = subprocess.run(["mongorestore", f"--uri={uri}", f"--nsInclude={src}.{coll}", f"--nsFrom={src}.{coll}",
                            f"--nsTo={SCRATCH}.{coll}", "--drop", f"/tmp/tscheck_t10c_dump"], capture_output=True, text=True)
        assert p.returncode == 0, p.stderr[-300:]


def drop_scratch():
    from pymongo import MongoClient
    shared_client().drop_database(SCRATCH)
    subprocess.run(["rm", "-rf", "/tmp/tscheck_t10c_dump"])


def test_differential_old_vs_new_and_restore():
    fx = build()
    old, new = http_reads("old", fx), http_reads("new", fx)
    for k in sorted(old):
        print(f"{k:24} old={old[k]} new={new[k]}")
    for k in ("known_active", "known_locked"):
        assert old[k] == new[k], k
    for k in sorted(old):
        if k.startswith("unk") or k.startswith("ticket"):
            ok = restrictive(old[k], new[k]) if "me" in old[k] else (new[k]["session"] in (400, 403) and
                                                                   (old[k] == new[k] or old[k]["session"] in (200, 500, 400)))
            assert ok, (k, old[k], new[k])
    assert new["unk_security"]["me"] in (401, 403) and new["unk_token"]["me"] == 401
    assert new["unk_age"]["age_state"] == "AGE_UNCONFIRMED" and new["unk_device"]["devices"][1] == ["unknown"]
    assert new["ticket_unknown_provider"]["session"] == 400
    try:
        live_a = run_on(accounts.db_name(), adapter_reads, fx)
        dump_restore(["identity_accounts", "identity_sessions"], {"identity_accounts": "aid", "identity_sessions": "sid"}, fx)
        rest_a = run_on(SCRATCH, adapter_reads, fx)
        drop_scratch()
        live_b = run_on(accounts.db_name(), adapter_reads_b, fx)
        dump_restore(["identity_identities", "identity_tokens"], {"identity_identities": "aid", "identity_tokens": "sid"}, fx)
        rest_b = run_on(SCRATCH, adapter_reads_b, fx)
        print("adapter live A", live_a)
        print("adapter live B", live_b)
        assert live_a == rest_a and live_b == rest_b
        assert live_a["unk_security"]["locked"] is True and live_a["unk_age"]["age"] == "AGE_UNCONFIRMED"
        assert live_a["unk_device"]["device"] == "unknown" and "unknown" in live_b["unk_provider"]["providers"]
        assert "None" in live_b["unk_token"]["kinds"]
    finally:
        drop_scratch()
