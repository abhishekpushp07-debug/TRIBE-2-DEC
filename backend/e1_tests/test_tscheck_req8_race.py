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
        real = await c.post(f"{API}/auth/email/verify", json={"email": email, "code": code}, headers=xff())
    return statuses, real.status_code


@pytest.mark.parametrize("run", [1, 2])
def test_parallel_wrong_guesses_capped(run):
    statuses, real = asyncio.run(_one_run(run))
    assert statuses.count(400) == 5 and statuses.count(429) == 10, statuses
    assert real != 200, f"real code accepted after lockout: {real}"
