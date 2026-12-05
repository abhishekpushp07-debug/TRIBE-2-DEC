"""JRN-55: 8 slow live uploads fill the upload pool; the 9th is shed 503; /auth/me p95 holds (+20 ms).
The slow bodies end with PNG bytes declared as JPEG, so they are refused at the sniff: nothing reaches the provider."""
import pytest  # noqa: E402  T17-R2: the load_isolated marker
import asyncio
import time

import httpx

from t16a import live_users, live_reserve, code, LIVE, png, KB, MB, _p95  # noqa: F401

ME = "http://localhost:8001/api/v1/auth/me"


async def _me(c, h, n):
    ms = []
    for _ in range(n):
        t = time.perf_counter()
        r = await c.get(ME, headers=h)
        assert r.status_code == 200, r.text
        ms.append((time.perf_counter() - t) * 1000)
    return ms


@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_live_slow_upload_isolation(live_users):
    (a1, up), (a2, me) = live_users
    size, chunk, pause = 1 * MB, 32 * KB, 0.5  # 32 chunks, about 16 s each
    body = png(size)
    grants = [live_reserve(up, "image/jpeg", size).json() for _ in range(9)]

    async def dribble():
        for i in range(0, size, chunk):
            await asyncio.sleep(pause)
            yield body[i:i + chunk]

    async def go():
        async with httpx.AsyncClient(timeout=150) as c:
            before = await _me(c, me, 40)
            slow = [asyncio.create_task(c.put(f"{LIVE}/{g['upload_id']}", content=dribble(), headers={
                **up, "x-upload-grant": g["upload_grant"], "content-type": "image/jpeg",
                "content-length": str(size)})) for g in grants[:8]]
            await asyncio.sleep(1.5)
            g9 = grants[8]
            shed = await c.put(f"{LIVE}/{g9['upload_id']}", content=body[:size], headers={
                **up, "x-upload-grant": g9["upload_grant"], "content-type": "image/jpeg"})
            during = await _me(c, me, 40)
            still = sum(not t.done() for t in slow)
            done = await asyncio.gather(*slow)
            return before, during, shed, still, done

    before, during, shed, still, done = asyncio.run(go())
    delta = _p95(during) - _p95(before)
    print(f"p95 before={_p95(before):.1f} during={_p95(during):.1f} delta={delta:.1f} shed={shed.status_code}/"
          f"{code(shed)} still={still} done={[ (r.status_code, code(r)) for r in done]}")
    assert shed.status_code == 503, shed.text
    assert still == 8
    assert all(r.status_code == 415 for r in done)  # slow bodies past 5 s are read under the upload budget
    assert delta <= 20, delta
