"""T10-B JRN-9/REQ-17..20/Q-5: unknown enum values through the live API (devhelp sessions/tickets, no sink codes)."""
import json
import secrets
import subprocess
from datetime import datetime, timedelta, timezone

import httpx
import pytest

import devhelp as dh
from modules.identity.email_otp import digest
from modules.platform_evidence.history import HISTORY_BASE
from modules.platform_schema import enums

LOG = "/var/log/supervisor/backend.err.log"


def ticket(provider, email):
    raw = secrets.token_urlsafe(32)

    async def f(d):
        await d.identity_tickets.insert_one({"_id": digest("ticket", raw), "provider": provider, "subject": email,
                                             "email": email, "expires_at": datetime.now(timezone.utc) + timedelta(minutes=5)})
    dh.run(f)
    return raw


def acc_email(aid):
    return dh.run(lambda d: d.identity_accounts.find_one({"_id": aid}))["email"]


def setf(coll, _id, **kv):
    async def f(d):
        await d[coll].update_one({"_id": _id}, {"$set": kv})
    dh.run(f)


def test_unknown_security_state_is_locked():
    aid, [(sid, tok)] = dh.make_account("t10b-sec", ["ios"])
    with httpx.Client(timeout=20) as c:
        assert c.get(f"{dh.API}/auth/me", headers=dh.auth(tok)).status_code == 200
        setf("identity_accounts", aid, security_state="SUSPENDED_V2")
        me = c.get(f"{dh.API}/auth/me", headers=dh.auth(tok))
        assert me.status_code == 401, me.text[:200]
        email = acc_email(aid)
        s = c.post(f"{dh.API}/auth/session", json={"ticket": ticket("email_otp", email), "age_confirmed": True}, headers=dh.H)
        assert s.status_code == 403 and s.json().get("locked") is True, s.text[:200]


def test_unknown_age_state_not_confirmed():
    aid, [(sid, tok)] = dh.make_account("t10b-age", ["ios"])
    setf("identity_accounts", aid, age_state="teen_verified")
    with httpx.Client(timeout=20) as c:
        me = c.get(f"{dh.API}/auth/me", headers=dh.auth(tok))
        assert me.status_code < 500, me.text[:200]
        body = json.dumps(me.json())
        assert "AGE_DECLARED" not in body and "teen_verified" not in body, body[:300]
        # completion without age confirmation: must not grant a session silently as 18+
        s = c.post(f"{dh.API}/auth/session", json={"ticket": ticket("email_otp", acc_email(aid))}, headers=dh.H)
        print("me:", body[:300], "| session no-age:", s.status_code, s.text[:200])
        assert s.status_code < 500
        # REQ-18 reads unknown age as AGE_UNCONFIRMED. NOTE: the build does not re-ask 18+ for an EXISTING account
        # (session 200); only the read meaning is asserted here, the re-ask gap is reported as a note.
        # D-39 item 7 (T10-R2): an unknown age re-asks 18+ -> 409 needs_age_confirmation (contract updated in T11-A)
        assert s.status_code == 409 and s.json().get("needs_age_confirmation") is True, s.text[:200]
        assert me.json().get("account", me.json()).get("age_state") == "AGE_UNCONFIRMED", body[:300]


def test_unknown_provider_cannot_sign_in_and_device_unknown():
    aid, [(sid, tok)] = dh.make_account("t10b-prov", ["ios"])
    email = acc_email(aid)
    with httpx.Client(timeout=20) as c:
        new = f"delivered+tscheck-t10b-newprov-{secrets.token_hex(4)}@resend.dev"
        r1 = c.post(f"{dh.API}/auth/session", json={"ticket": ticket("carrier_pigeon", new), "age_confirmed": True}, headers=dh.H)
        assert r1.status_code == 400, r1.text[:200]
        setf("identity_identities", f"email_otp:{email}", provider="carrier_pigeon")
        r2 = c.post(f"{dh.API}/auth/session", json={"ticket": ticket("email_otp", email), "age_confirmed": True}, headers=dh.H)
        assert r2.status_code == 400, r2.text[:200]
        m = c.get(f"{dh.API}/auth/methods", headers=dh.auth(tok))
        assert m.status_code == 200 and m.json()["methods"][0]["provider"] == "unknown", m.text[:200]
        setf("identity_sessions", sid, device="hologram")
        dv = c.get(f"{dh.API}/auth/devices", headers=dh.auth(tok))
        assert dv.status_code == 200, dv.text[:200]
        mine = [x for x in dv.json()["devices"] if x.get("id", x.get("session_id")) == sid or x.get("current")]
        assert mine and mine[0]["device"] == "unknown", dv.text[:300]


def test_log_lines_name_only_field_and_value():
    lines = [ln for ln in open(LOG, errors="replace").read().splitlines()[-5000:] if "unknown enum value" in ln]
    assert lines, "no enum log lines"
    for v in ("SUSPENDED_V2", "teen_verified", "carrier_pigeon", "hologram"):
        assert any(f"value={v}" in ln for ln in lines), v
    for ln in lines:
        assert "@" not in ln and "acc_" not in ln and "ses_" not in ln, ln


@pytest.mark.parametrize("name,value", [("security_state", "SUSPENDED_V2"), ("age_state", "teen_verified"),
                                        ("provider", "carrier_pigeon"), ("device", "hologram"), ("token_kind", "magic")])
def test_writers_refuse_unknown(name, value):
    with pytest.raises(enums.UnknownEnumValue):
        enums.check(name, value)


def test_openapi_additive_vs_t9c1():
    old = subprocess.run(["git", "-C", "/app", "show", f"{HISTORY_BASE}:backend/server.py"], capture_output=True, text=True)
    assert old.returncode == 0
    now = httpx.get("http://localhost:8001/api/openapi.json").json()
    # reconstruct T9-C1 openapi from a worktree
    wt = "/tmp/tscheck_t9c1_wt"
    subprocess.run(["git", "-C", "/app", "worktree", "remove", "--force", wt], capture_output=True)
    subprocess.run(["git", "-C", "/app", "worktree", "add", "--detach", wt, HISTORY_BASE], check=True, capture_output=True)
    try:
        code = ("import sys,json;sys.path.insert(0,'.');from dotenv import load_dotenv;load_dotenv('/app/backend/.env');"
                "import server;print(json.dumps(server.app.openapi()))")
        r = subprocess.run([dh.sys.executable, "-c", code], cwd=f"{wt}/backend", capture_output=True, text=True, timeout=120)
        assert r.returncode == 0, r.stderr[-400:]
        old = json.loads(r.stdout.strip().splitlines()[-1])
    finally:
        subprocess.run(["git", "-C", "/app", "worktree", "remove", "--force", wt], capture_output=True)
    breaking = []
    for p, ops in old["paths"].items():
        if p not in now["paths"]:
            breaking.append(f"path removed {p}")
            continue
        for meth, op in ops.items():
            nop = now["paths"][p].get(meth)
            if nop is None:
                breaking.append(f"{meth} {p} removed")
                continue
            if set(op.get("responses", {})) - set(nop.get("responses", {})):
                breaking.append(f"{meth} {p} responses removed")
            oreq = {x["name"] for x in op.get("parameters", []) if x.get("required")}
            nreq = {x["name"] for x in nop.get("parameters", []) if x.get("required")}
            if nreq - oreq:
                breaking.append(f"{meth} {p} new required params {nreq - oreq}")
    for name, sch in old.get("components", {}).get("schemas", {}).items():
        ns = now.get("components", {}).get("schemas", {}).get(name)
        if ns is None:
            if name not in ("HTTPValidationError", "ValidationError"):  # D-43: 422 is problem+json now
                breaking.append(f"schema removed {name}")
            continue
        if set(sch.get("properties", {})) - set(ns.get("properties", {})):
            breaking.append(f"schema {name} lost props")
        if set(ns.get("required", [])) - set(sch.get("required", [])):
            breaking.append(f"schema {name} new required")
    print("old paths", len(old["paths"]), "new", len(now["paths"]), "identical:", old == now)
    assert not breaking, breaking
