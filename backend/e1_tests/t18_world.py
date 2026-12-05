"""Shared T18 synthetic world: 3 tscheck accounts signed in once per pytest process (3 sink codes)."""
import asyncio
import os
import re
import subprocess

import httpx

from conftest import API, fresh_email, sink_code, xff

_W: dict = {}


def H(s):
    return {**xff(), "Authorization": f"Bearer {s['access_token']}"}


def world():
    if not _W:
        for k in ("a", "b", "c"):
            email = fresh_email(f"t18{k}")
            code = sink_code(email)
            v = httpx.post(f"{API}/auth/email/verify", json={"email": email, "code": code}, headers=xff(), timeout=30)
            assert v.status_code == 200, v.text[:200]
            sr = httpx.post(f"{API}/auth/session", json={"ticket": v.json()["ticket"], "age_confirmed": True}, headers=xff(), timeout=30)
            assert sr.status_code == 200, sr.text[:200]
            s = sr.json()
            h = H(s)
            am = httpx.get(f"{API}/auth/me", headers=h, timeout=30).json()
            me = httpx.patch(f"{API}/profile/me", headers=h, timeout=30,
                             json={"expected_rev": 0, "fields": {"display_name": {"value": f"tscheck t18{k}"}}})
            assert me.status_code == 200 and me.json()["handle"], me.text[:200]
            _W[k] = {"s": s, "h": h, "handle": me.json()["handle"], "email": email, "code": code, "me": am}
    return _W


def erasure_code(email: str, account_id: str) -> str:
    """Issue an erasure-scoped code in-process with a sink sender (mirrors tests/identity_sink.py)."""
    code = r'''
import asyncio,sys
sys.path.insert(0,"/app/backend/tests"); sys.path.insert(0,"/app/backend")
import identity_sink
sys.exit(asyncio.run(identity_sink.main(sys.argv[1],"erasure:"+sys.argv[2])))
'''
    r = subprocess.run(["/root/.venv/bin/python", "-c", code, email, account_id], capture_output=True, text=True, timeout=60, cwd="/app/backend")
    m = re.search(r"code: (\d{6})", r.stdout)
    assert m, r.stderr[-300:]
    return m.group(1)


def mdb():
    import sys
    sys.path.insert(0, "/app/backend")
    from dotenv import load_dotenv
    load_dotenv("/app/backend/.env")
    from pymongo import MongoClient
    from modules.identity.accounts import db_name
    return MongoClient(os.environ["MONGO_URL"])[db_name()]


def aid(k):
    return world()[k]["s"]["account"]["id"]
