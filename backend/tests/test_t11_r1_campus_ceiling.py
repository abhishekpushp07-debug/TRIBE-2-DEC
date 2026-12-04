"""Tribe 11 R1 · campus sign-in ceiling (Ruling 2, REQ-15): 300 code requests per trusted hop per hour."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.identity import email_otp  # noqa: E402
from modules.identity.tests.support import MEASURE_DIR, ident  # noqa: E402,F401
from tests.test_t11_p1_idempotency import _run  # noqa: E402

REQ = "/api/v1/auth/email/request"


def test_campus_nat_300_addresses_one_ip_then_301st_refused_per_address_unchanged(ident):  # noqa: F811
    _db, sink, _ = ident  # the fixture's fake provider: no mail leaves the process

    async def f(c):
        nat = []
        for i in range(301):  # spoofed first hops vary; the trusted (right-most) hop is the campus NAT
            r = await c.post(REQ, json={"email": f"r1-student{i}@example.com"},
                             headers={"x-forwarded-for": f"10.{i // 250}.{i % 250}.1, 198.51.100.77"})
            nat.append((r.status_code, r.headers.get("retry-after"), r.headers.get("content-type")))
        per_address = [(await c.post(REQ, json={"email": "r1-one@example.com"},
                                     headers={"x-forwarded-for": "198.51.100.78"})).status_code for _ in range(6)]
        return nat, per_address
    nat, per_address = _run(f)
    assert email_otp.MAX_PER_IP == 300 and email_otp.MAX_PER_EMAIL == 5 and email_otp.MAX_WRONG == 5
    assert [s for s, _, _ in nat[:300]] == [200] * 300 and len(sink) >= 300  # all 300 accepted at the limit layer
    status, retry_after, ctype = nat[300]
    assert status == 429 and int(retry_after) > 0 and ctype == "application/problem+json"  # the 301st
    assert per_address == [200] * 5 + [429]  # the per-address limit is unchanged
    (MEASURE_DIR / "t11_r1.json").write_text(json.dumps({
        "one_trusted_hop_addresses": 300, "accepted": sum(s == 200 for s, _, _ in nat[:300]),
        "request_301": status, "retry_after_s": int(retry_after), "per_address_6_tries": per_address}))
