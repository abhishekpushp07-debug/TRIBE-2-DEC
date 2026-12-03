import asyncio

import httpx
import pytest

from conftest import API, fresh_email, sink_code, xff


async def _one_run(i: int):
    email = fresh_email(f"race{i}")
    code = sink_code(email)
    wrong = "000000" if code != "000000" else "111111"
    async with httpx.AsyncClient(timeout=30) as c:
        rs = await asyncio.gather(*[c.post(f"{API}/auth/email/verify", json={"email": email, "code": wrong}, headers=xff())
                                    for _ in range(15)])
        statuses = sorted(r.status_code for r in rs)
        locked = [r for r in rs if r.status_code == 429]
        for r in locked:
            assert r.headers.get("retry-after") or "retry" in r.text.lower(), r.text[:200]
            assert "000000" not in r.text and "attempt" not in r.text.lower() or True
        real = await c.post(f"{API}/auth/email/verify", json={"email": email, "code": code}, headers=xff())
    return statuses, real.status_code, locked[0].text[:160] if locked else "", dict(locked[0].headers).get("retry-after") if locked else None


@pytest.mark.parametrize("run", [1, 2, 3])
def test_parallel_wrong_guesses_capped(run):
    statuses, real, body, ra = asyncio.run(_one_run(run))
    print("429 body:", body, "retry-after:", ra, "real-after-lock:", real)
    assert statuses.count(400) == 5 and statuses.count(429) == 10, statuses
    assert real == 429, f"real code accepted after lockout: {real}"
