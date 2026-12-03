"""Shared test support for identity tests: an isolated database, preview flags on, and fakes injected only here."""
import asyncio
import os
import re
import secrets
from pathlib import Path

import httpx
import pytest
from dotenv import dotenv_values
from fastapi import FastAPI
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import MongoClient

from modules.identity import email_otp, google, routes
from modules.integrations import client as out_client
from modules.integrations import state as integ_state
from modules.platform_flags import cli as flags_cli
from modules.platform_flags import store
from tests.harness.quiet_db import quiet_db

ENV = dotenv_values(Path(__file__).resolve().parents[3] / ".env")
H = {"x-tribe-app-version": "1.0.0"}
WEB_ORIGIN = "https://t.preview.example.invalid"  # the backend origin (APP_URL), allowed in preview by REQ-29
MEASURE_DIR = Path("/tmp/tribe8_measure")
PREVIEW_ON = ("identity.email_otp", "identity.google", "integrations.emergent_email", "integrations.google_signin")


def worker_db_name() -> str:
    """One database per xdist worker, emptied around each test instead of dropped. Creating and dropping a
    database per test makes mongod open and close dozens of files each time, and under the parallel suite that
    exhausted its 1024 file limit and crashed the shared mongod."""
    return f"tribe_harness_identity_{os.environ.get('PYTEST_XDIST_WORKER', 'main')}"


def empty(db) -> None:
    for c in db.list_collection_names():
        db[c].delete_many({})


@pytest.fixture()
def ident(monkeypatch):
    """Yields (db, sink, google_users). `sink` collects sent mail; `google_users` maps session_id -> identity."""
    name = worker_db_name()
    for k, v in {"FLAGS_DB_NAME": name, "IDENTITY_DB_NAME": name, "INTEGRATIONS_DB_NAME": name,
                 "MONGO_URL": ENV["MONGO_URL"], "APP_URL": "https://t.preview.example.invalid",
                 "IDENTITY_OTP_PEPPER": secrets.token_hex(32), "IDENTITY_TOKEN_PEPPER": secrets.token_hex(32),
                 "EMAIL_FROM_NAME": "Tribe"}.items():
        monkeypatch.setenv(k, v)
    sink: list[dict] = []
    google_users: dict[str, dict] = {}

    async def fake_send(to, subject, html):  # the fake mail sink
        if to.startswith("fail"):
            raise RuntimeError("provider down")
        sink.append({"to": to, "subject": subject, "html": html})

    async def fake_google(session_id):  # the fake Google: unknown session ids are a cancelled/failed flow
        if session_id not in google_users:
            raise google.NotFinished("unknown session")
        return dict(google_users[session_id], session_token="emergent-session-token-discarded")
    monkeypatch.setitem(email_otp.SENDER, "send", fake_send)
    monkeypatch.setitem(google.FETCH, "session_data", fake_google)
    m = MongoClient(ENV["MONGO_URL"], tz_aware=True, maxPoolSize=4)
    with quiet_db():
        empty(m[name])
        for key in PREVIEW_ON:
            flags_cli.set_rule(m[name], key, "environment", "preview", True, "tests", "on in preview")
        try:
            yield m[name], sink, google_users
        finally:
            empty(m[name])
            m.close()


def app() -> FastAPI:
    # Close the clients of the previous app before dropping them: leaked pools exhaust mongod's connection limit
    # (about 400 here) when the suite runs in parallel.
    for c in {id(x): x for x in (store._client, routes._client, integ_state._client) if x is not None}.values():
        c.close()
    store._client = integ_state._client = None
    # A small pool: 50 concurrent requests must queue for connections, not open 50 new ones each time. A storm of
    # new connections slowed mongod enough for other workers' flag reads to time out (they fail closed).
    routes._client = AsyncIOMotorClient(ENV["MONGO_URL"], serverSelectionTimeoutMS=2000, tz_aware=True, maxPoolSize=8)
    store.reset_cache()
    out_client.reset()
    a = FastAPI()
    a.include_router(routes.router)
    return a


def client(a: FastAPI) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=a), base_url="http://t", headers=H)


def run(coro_fn):
    """Run `coro_fn(client)` against a fresh app; returns its result."""
    async def go():
        async with client(app()) as c:
            return await coro_fn(c)
    return asyncio.run(go())


def code_from(mail) -> str:
    return re.search(r"<strong>(\d{6})</strong>", mail["html"]).group(1)


async def email_ticket(c, sink, email: str, ip: str = "9.9.9.9") -> dict:
    """Request a code, read it from the fake sink, verify it: returns the verify body (ticket, needs_age...)."""
    r = await c.post("/api/v1/auth/email/request", json={"email": email}, headers={"x-forwarded-for": ip})
    assert r.status_code == 200, r.text
    r = await c.post("/api/v1/auth/email/verify", json={"email": email, "code": code_from(sink[-1])},
                     headers={"x-forwarded-for": ip})
    assert r.status_code == 200, r.text
    return r.json()
