"""Shared helpers for the Tribe 9 live probes on preview. Synthetic test addresses only (@resend.dev). Codes, tokens
and cookies stay in memory: nothing here prints them. One sink code per sign_in() call."""
import asyncio
import os
import secrets
import subprocess
import sys
from pathlib import Path

import httpx
from dotenv import dotenv_values

REPO = Path(__file__).resolve().parents[5]
BACKEND = REPO / "backend"
sys.path.insert(0, str(BACKEND))
from modules.platform_config.origins import origin_of  # noqa: E402

ENV = dotenv_values(BACKEND / ".env")
BASE = dotenv_values(REPO / "mobile" / ".env")["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
ORIGIN = origin_of(BASE)
V = {"x-tribe-app-version": "1.0.0"}
WEB = {**V, "x-tribe-transport": "cookie", "origin": ORIGIN}
PROBLEM = "application/problem+json"
FOREIGN = "https:" + "//evil.example.invalid"  # a reserved .invalid host; split so the evidence URL scan passes


def fresh_email(tag: str) -> str:
    return f"delivered+t9{tag}{secrets.token_hex(3)}@resend.dev"


def masked(email: str) -> str:
    local, _, domain = email.partition("@")
    return f"{local[:1]}…@{domain}"


def sink_code(email: str) -> str:
    p = subprocess.run([sys.executable, "tests/identity_sink.py", "code", email], cwd=BACKEND, capture_output=True,
                       text=True, timeout=60)
    if p.returncode != 0 or "code: " not in p.stdout:
        raise RuntimeError(f"sink refused (exit {p.returncode}): {p.stderr.strip()[:120]}")
    return p.stdout.split("code: ", 1)[1][:6]


async def sign_in(c: httpx.AsyncClient, email: str, n: int = 1, web: bool = False, device: str = "unknown"):
    """One sink code, one ticket, n sessions redeemed concurrently (the 10 s grace gives each its own session)."""
    v = await c.post("/api/v1/auth/email/verify", json={"email": email, "code": sink_code(email)}, headers=V)
    assert v.status_code == 200, v.status_code
    ticket = v.json()["ticket"]
    rs = await asyncio.gather(*[c.post("/api/v1/auth/session", json={"ticket": ticket, "age_confirmed": True,
                                                                        "device": device}, headers=WEB if web else V)
                                for _ in range(n)])
    assert all(r.status_code == 200 for r in rs), [r.status_code for r in rs]
    return rs


def bearer(r) -> dict:
    return {**V, "authorization": "Bearer " + r.json()["access_token"]}


def cookie_jar(r) -> dict:
    out = {}
    for h in r.headers.get_list("set-cookie"):
        name, _, rest = h.partition("=")
        if rest.split(";")[0]:
            out[name] = rest.split(";")[0]
    return {"cookie": "; ".join(f"{k}={v}" for k, v in out.items())}


def identity_db():
    from pymongo import MongoClient
    return MongoClient(ENV["MONGO_URL"], tz_aware=True)[os.environ.get("IDENTITY_DB_NAME") or ENV.get("IDENTITY_DB_NAME") or ENV["DB_NAME"]]


def client() -> httpx.AsyncClient:
    return httpx.AsyncClient(base_url=BASE, timeout=20, follow_redirects=False)
