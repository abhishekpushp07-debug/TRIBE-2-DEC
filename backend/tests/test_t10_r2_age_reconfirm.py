"""Tribe 10 R2 (D-39 item 7): an existing account whose age isn't confirmed must confirm 18+ again at its next sign-in."""
import logging

from modules.identity import sessions
from modules.identity.tests.support import ident  # noqa: F401
from tests.test_t10_p1_schema import _run
from tests.test_t10_p4_enums import _account, _ticket


async def _prep(d, email, age_state):
    acc, iss = await _account(d, email)
    await d.identity_accounts.update_one({"_id": acc.id}, {"$set": {"age_state": age_state, "security_version": 2,
                                                                    "identities_version": 3}})
    return acc, iss


async def _start(d, raw, confirmed):
    try:
        return await sessions.start_session(d, raw, confirmed, "ios"), None
    except sessions.Refused as e:
        return None, e


def test_unknown_or_unconfirmed_age_asks_again_then_confirming_works(ident, caplog):  # noqa: F811
    caplog.set_level(logging.INFO, logger="identity.sessions")

    async def f(d):
        out = {}
        for label, state in (("unknown", "TEEN_VERIFIED"), ("unconfirmed", "AGE_UNCONFIRMED")):
            email = f"r2-{label}@example.com"
            acc, _ = await _prep(d, email, state)
            raw = await _ticket(d, "email_otp", email)
            _, asked = await _start(d, raw, None)
            issued, err = await _start(d, raw, True)  # the same ticket, now confirmed
            doc = await d.identity_accounts.find_one({"_id": acc.id})
            out[label] = (asked.status, asked.extra, issued is not None and err is None, issued.account.id == acc.id,
                          doc["age_state"], doc["security_version"], doc["identities_version"])
        return out
    out = _run(f)
    for label in ("unknown", "unconfirmed"):
        assert out[label] == (409, {"needs_age_confirmation": True}, True, True, "AGE_DECLARED", 2, 3), (label, out[label])
    msgs = [r.getMessage() for r in caplog.records if r.name == "identity.sessions"]
    assert any("field=age_state value=AGE_UNCONFIRMED" in m for m in msgs) and not any("@" in m for m in msgs)


def test_declining_gives_no_session_and_keeps_the_account(ident):  # noqa: F811
    async def f(d):
        acc, old = await _prep(d, "r2-decline@example.com", "TEEN_VERIFIED")
        raw = await _ticket(d, "email_otp", "r2-decline@example.com")
        before = await d.identity_sessions.count_documents({"account_id": acc.id})
        issued, err = await _start(d, raw, False)
        spent, _ = await _start(d, raw, True)  # the declined ticket is spent, as for a new account
        doc = await d.identity_accounts.find_one({"_id": acc.id})
        return (issued, err.status, err.extra, err.message, doc is not None, doc["age_state"],
                await d.identity_sessions.count_documents({"account_id": acc.id}) - before,
                await sessions.authenticate(d, old.access_token) is not None)
    issued, status, extra, msg, kept, age, new_sessions, old_alive = _run(f)
    assert issued is None and status == 403 and extra == {"under_18": True} and msg == sessions.UNDER_18
    assert kept and age == "TEEN_VERIFIED" and new_sessions == 0
    assert old_alive  # existing sessions are unchanged: no forced sign-out


def test_confirmed_accounts_get_no_extra_prompt(ident):  # noqa: F811
    async def f(d):
        acc, _ = await _account(d, "r2-adult@example.com")
        issued, err = await _start(d, await _ticket(d, "email_otp", "r2-adult@example.com"), None)
        return err, issued.account.id == acc.id, (await d.identity_accounts.find_one({"_id": acc.id}))["age_state"]
    err, same, age = _run(f)
    assert err is None and same and age == "AGE_DECLARED"
