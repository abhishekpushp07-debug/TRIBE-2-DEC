"""Tribe 10 P4 · CS-154: the enum registry. REQ-17..REQ-19 · JRN-9 · Q-5 (one fixture per enum)."""
import logging
import secrets
from datetime import datetime, timedelta, timezone

import pytest

from modules.identity import accounts, devices, sessions
from modules.identity.email_otp import digest
from modules.platform_schema import enums
from modules.identity.tests.support import ident  # noqa: F401
from tests.test_t10_p1_schema import _run


async def _ticket(d, provider: str, email: str) -> str:
    raw = secrets.token_urlsafe(32)
    await d.identity_tickets.insert_one({"_id": digest("ticket", raw), "provider": provider, "subject": email,
                                         "email": email, "expires_at": datetime.now(timezone.utc) + timedelta(minutes=5)})
    return raw


async def _account(d, email: str):
    acc, _ = await accounts.resolve_or_create(d, "email_otp", email, email, True)
    return acc, await sessions.issue(d, acc, "ios")


def test_q5_jrn9_unknown_values_read_most_restrictive(ident, caplog):  # noqa: F811
    caplog.set_level(logging.WARNING, logger="platform_schema.enums")

    async def f(d):
        out = {}
        # security_state: an unknown value is read as locked
        acc, iss = await _account(d, "p4-state@example.com")
        await d.identity_accounts.update_one({"_id": acc.id}, {"$set": {"security_state": "SUSPENDED_V2"}})
        out["security_state"] = await sessions.authenticate(d, iss.access_token) is None
        try:
            await sessions.start_session(d, await _ticket(d, "email_otp", "p4-state@example.com"), None, "ios")
            out["security_state"] = False
        except sessions.Refused as e:
            out["security_state"] &= e.status == 403 and e.extra.get("locked") is True
        # age_state: an unknown value means 18+ is not confirmed
        acc2, _ = await _account(d, "p4-age@example.com")
        await d.identity_accounts.update_one({"_id": acc2.id}, {"$set": {"age_state": "TEEN_VERIFIED"}})
        out["age_state"] = accounts.Account.from_mongo(await d.identity_accounts.find_one({"_id": acc2.id})).age_state == "AGE_UNCONFIRMED"
        # provider: an unknown value can't be used to sign in (on the ticket, or on the stored identity)
        acc3, iss3 = await _account(d, "p4-prov@example.com")
        refused = []
        for raw in (await _ticket(d, "carrier_pigeon", "p4-new@example.com"), None):
            if raw is None:
                await d.identity_identities.update_one({"_id": "email_otp:p4-prov@example.com"}, {"$set": {"provider": "carrier_pigeon"}})
                raw = await _ticket(d, "email_otp", "p4-prov@example.com")
            try:
                await sessions.start_session(d, raw, True, "ios")
                refused.append(False)
            except sessions.Refused as e:
                refused.append(e.status == 400)
        methods = await accounts.list_methods(d, acc3.id)
        out["provider"] = all(refused) and methods["methods"][0]["provider"] == "unknown"
        # device: an unknown value shows as "unknown"
        await d.identity_sessions.update_one({"_id": iss3.session_id}, {"$set": {"device": "hologram"}})
        listing = await devices.list_devices(d, acc3.id, iss3.session_id, None, 50)
        out["device"] = listing["devices"][0]["device"] == "unknown"
        # token kind: an unknown value is never accepted
        acc5, iss5 = await _account(d, "p4-kind@example.com")
        await d.identity_tokens.update_one({"_id": sessions.tdigest(iss5.access_token)}, {"$set": {"kind": "magic"}})
        out["token_kind"] = await sessions.authenticate(d, iss5.access_token) is None
        return out
    out = _run(f)
    assert out == dict.fromkeys(("security_state", "age_state", "provider", "device", "token_kind"), True), out
    assert len(out) == len(enums.REGISTRY)  # Q-5: one fixture per enum, 5/5 restrictive = 100%
    logged = [r.getMessage() for r in caplog.records]
    for field, value in (("security_state", "SUSPENDED_V2"), ("age_state", "TEEN_VERIFIED"),
                         ("provider", "carrier_pigeon"), ("device", "hologram")):
        assert any(f"field={field} value={value}" in m for m in logged), (field, logged)
    assert not any("@" in m for m in logged)  # field and value names only, never user data


@pytest.mark.parametrize("name, value", [("security_state", "SUSPENDED_V2"), ("age_state", "AGE_UNCONFIRMED"),
                                         ("provider", "unknown"), ("device", "hologram"), ("token_kind", "magic")])
def test_req19_writers_refuse_values_outside_the_registry(name, value):
    with pytest.raises(enums.UnknownEnumValue, match=name):
        enums.check(name, value)


def test_every_writable_value_has_a_meaning():
    for e in enums.REGISTRY.values():
        assert set(e.writable) <= set(e.values) and (e.unknown_reads_as is None or e.unknown_reads_as in e.values)


def test_known_values_read_unchanged():
    for name, e in enums.REGISTRY.items():
        for v in e.values:
            assert enums.read(name, v) == v
