"""Tribe 8 P2 (REQ-7..10, REQ-21, JRN-1 backend half): email one-time code with a fake mail sink (tests only)."""
import asyncio
import re
import secrets

import httpx
import pytest
from dotenv import dotenv_values
from fastapi import FastAPI
from pymongo import MongoClient

from modules.identity import email_otp, routes
from modules.integrations import client as out_client
from modules.integrations import state as integ_state
from modules.platform_flags import cli as flags_cli
from modules.platform_flags import store
from tests.harness.quiet_db import quiet_db
from modules.identity.tests.support import app as support_app, empty, worker_db_name

ENV = dotenv_values(__import__("pathlib").Path(__file__).resolve().parents[3] / ".env")
H = {"x-tribe-app-version": "1.0.0"}


@pytest.fixture()
def otp(monkeypatch):
    name = worker_db_name()
    for k, v in {"FLAGS_DB_NAME": name, "IDENTITY_DB_NAME": name, "INTEGRATIONS_DB_NAME": name,
                 "MONGO_URL": ENV["MONGO_URL"], "APP_URL": "https://t.preview.example.invalid",
                 "IDENTITY_OTP_PEPPER": secrets.token_hex(32), "EMAIL_FROM_NAME": "Tribe"}.items():
        monkeypatch.setenv(k, v)
    sink: list[dict] = []

    async def fake_send(to, subject, html):  # the fake mail sink, injected only here
        if sink is not None and to.startswith("fail"):
            raise RuntimeError("provider down")
        sink.append({"to": to, "subject": subject, "html": html})
    monkeypatch.setitem(email_otp.SENDER, "send", fake_send)
    m = MongoClient(ENV["MONGO_URL"], tz_aware=True, maxPoolSize=4)
    with quiet_db():
        empty(m[name])
        for key in ("identity.email_otp", "integrations.emergent_email"):
            flags_cli.set_rule(m[name], key, "environment", "preview", True, "tests", "on in preview")
        try:
            yield m[name], sink
        finally:
            empty(m[name])
            m.close()


def call(*reqs):
    support_app()  # closes the previous app's clients
    store.reset_cache()
    out_client.reset()
    app = FastAPI()
    app.include_router(routes.router)

    async def go():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
            return [await c.post(p, json=b, headers={**H, "x-forwarded-for": ip}) for p, b, ip in reqs]
    return asyncio.run(go())


def code_from(mail):
    return re.search(r"<strong>(\d{6})</strong>", mail["html"]).group(1)


def test_request_then_verify_once(otp, caplog):
    db, sink = otp
    r = call(("/api/v1/auth/email/request", {"email": " Ana@Example.com "}, "1.1.1.1"))[0]
    assert r.status_code == 200 and r.json() == {"status": "sent", "expires_in": 600}
    code = code_from(sink[0])
    assert sink[0]["to"] == "ana@example.com" and "Tribe" in sink[0]["subject"]
    stored = str(list(db.identity_otp.find())) + str(list(db.identity_otp_requests.find()))
    assert code not in stored and code not in caplog.text and code not in r.text
    wrong, ok, again = call(("/api/v1/auth/email/verify", {"email": "ana@example.com", "code": "000000" if code != "000000" else "111111"}, "1.1.1.1"),
                            ("/api/v1/auth/email/verify", {"email": "ana@example.com", "code": code}, "1.1.1.1"),
                            ("/api/v1/auth/email/verify", {"email": "ana@example.com", "code": code}, "1.1.1.1"))
    assert wrong.status_code == 400 and ok.status_code == 200 and again.status_code == 400
    body = ok.json()
    assert body["status"] == "verified" and body["needs_age_confirmation"] is True and len(body["ticket"]) >= 40
    assert body["ticket"] not in str(list(db.identity_tickets.find()))  # only its digest is stored


def test_same_answer_for_known_and_unknown_emails(otp):
    db, _ = otp
    db.identity_accounts.insert_one({"_id": "acc_X", "email": "known@example.com", "primary_identity": "email_otp:known@example.com",
                                     "age_state": "AGE_DECLARED", "policy_epoch": 0})
    a, b = call(("/api/v1/auth/email/request", {"email": "known@example.com"}, "2.2.2.2"),
                ("/api/v1/auth/email/request", {"email": "unknown@example.com"}, "2.2.2.2"))
    assert (a.status_code, a.json()) == (b.status_code, b.json())


def test_limits_per_email_per_address_and_wrong_codes(otp):
    db, sink = otp
    rs = call(*[("/api/v1/auth/email/request", {"email": "lim@example.com"}, "3.3.3.3")] * 6)
    assert [r.status_code for r in rs] == [200] * 5 + [429] and rs[-1].headers["retry-after"]
    rs = call(*[("/api/v1/auth/email/request", {"email": f"u{i}@example.com"}, "4.4.4.4") for i in range(21)])
    assert [r.status_code for r in rs][-1] == 429 and [r.status_code for r in rs][:20] == [200] * 20
    call(("/api/v1/auth/email/request", {"email": "w@example.com"}, "5.5.5.5"))
    code = code_from(sink[-1])
    bad = "000000" if code != "000000" else "111111"
    rs = call(*[("/api/v1/auth/email/verify", {"email": "w@example.com", "code": bad}, "5.5.5.5")] * 5,
              ("/api/v1/auth/email/verify", {"email": "w@example.com", "code": code}, "5.5.5.5"))
    assert [r.status_code for r in rs] == [400] * 5 + [429]  # locked even for the right code


def test_send_failure_is_a_clear_retry_message_and_no_code_kept(otp):
    db, _ = otp
    r = call(("/api/v1/auth/email/request", {"email": "fail@example.com"}, "6.6.6.6"))[0]
    assert r.status_code == 503 and r.json()["title"] == "We couldn't send the code. Try again in a minute."
    assert db.identity_otp.count_documents({}) == 0


def test_flag_off_is_404(otp):
    db, _ = otp
    flags_cli.set_rule(db, "identity.email_otp", "environment", "preview", False, "tests", "off")
    assert call(("/api/v1/auth/email/request", {"email": "x@example.com"}, "7.7.7.7"))[0].status_code == 404
