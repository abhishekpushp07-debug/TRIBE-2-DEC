"""REQ-8 under concurrency (iteration 12 finding): parallel guesses and parallel requests cannot beat the limits."""
import asyncio

from modules.identity import email_otp
from modules.identity.tests.support import code_from, ident, run  # noqa: F401

REQ, VER = "/api/v1/auth/email/request", "/api/v1/auth/email/verify"


def test_15_parallel_wrong_guesses_get_at_most_5_comparisons(ident):
    db, sink, _ = ident

    async def go(c):
        assert (await c.post(REQ, json={"email": "par@example.com"}, headers={"x-forwarded-for": "5.5.5.5"})).status_code == 200
        right = code_from(sink[-1])
        wrong = "000000" if right != "000000" else "111111"
        rs = await asyncio.gather(*[c.post(VER, json={"email": "par@example.com", "code": wrong}) for _ in range(15)])
        after = await c.post(VER, json={"email": "par@example.com", "code": right})
        return [r.status_code for r in rs], after
    codes, after = run(go)
    assert codes.count(400) == 5 and codes.count(429) == 10, codes
    assert after.status_code == 429 and after.json()["reason"] == "limited"  # even the right code: locked
    assert db.identity_tickets.count_documents({}) == 0


def test_right_code_after_4_wrong_still_works_and_expired_is_distinct(ident):
    db, sink, _ = ident

    async def go(c):
        await c.post(REQ, json={"email": "four@example.com"})
        right = code_from(sink[-1])
        wrong = "000000" if right != "000000" else "111111"
        bad = [await c.post(VER, json={"email": "four@example.com", "code": wrong}) for _ in range(4)]
        ok = await c.post(VER, json={"email": "four@example.com", "code": right})
        reuse = await c.post(VER, json={"email": "four@example.com", "code": right})
        return bad, ok, reuse
    bad, ok, reuse = run(go)
    assert [b.json()["reason"] for b in bad] == ["code_wrong"] * 4 and ok.status_code == 200
    assert reuse.status_code == 400 and reuse.json()["reason"] == "code_expired"


def test_parallel_requests_cannot_exceed_5_per_email(ident):
    db, sink, _ = ident

    async def go(c):
        rs = await asyncio.gather(*[c.post(REQ, json={"email": "burst@example.com"}, headers={"x-forwarded-for": f"6.6.6.{i}"})
                                    for i in range(12)])
        return [r.status_code for r in rs]
    codes = run(go)
    assert codes.count(200) <= 5 and codes.count(200) >= 1 and set(codes) <= {200, 429}, codes
    assert len(sink) == codes.count(200)


def test_a_failed_send_does_not_use_up_the_persons_codes(ident, monkeypatch):
    db, sink, _ = ident
    real = email_otp.SENDER["send"]

    async def down(to, subject, html):
        raise RuntimeError("email 429 (provider throttled)")
    monkeypatch.setitem(email_otp.SENDER, "send", down)
    fails = [run(lambda c: c.post(REQ, json={"email": "out@example.com"})) for _ in range(6)]
    assert [r.status_code for r in fails] == [503] * 6
    monkeypatch.setitem(email_otp.SENDER, "send", real)
    oks = [run(lambda c: c.post(REQ, json={"email": "out@example.com"})).status_code for _ in range(5)]
    assert oks == [200] * 5  # the outage did not spend the 5 codes per hour
