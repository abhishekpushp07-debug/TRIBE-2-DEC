"""T11-R2 live probe on preview. (1) Sign-out with one key 5 times (3 at once). (2) 64 raw sockets that send headers and
never the body, while one user makes 40 /me calls. devhelp-style synthetic accounts (0 sink codes). Counts only."""
import asyncio
import json
import statistics
import sys
import time
import uuid

import httpx

sys.path.insert(0, "/app/backend/e1_tests")
from devhelp import API, H, make_account

HOST, PORT = "127.0.0.1", 8001


async def slow_socket(token):
    r, w = await asyncio.open_connection(HOST, PORT)
    w.write((f"POST /api/v1/auth/devices/signout-others HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer {token}\r\n"
             "Content-Type: application/json\r\nContent-Length: 64\r\n\r\n").encode())
    await w.drain()
    t = time.perf_counter()
    line = await r.readline()
    w.close()
    return line.split()[1].decode() if line else "closed", round(time.perf_counter() - t, 2)


async def main(sign, attacker, user):
    async with httpx.AsyncClient(timeout=30) as c:
        h = {**H, "Authorization": f"Bearer {sign}", "Idempotency-Key": "live-r2-" + uuid.uuid4().hex[:16]}
        burst = await asyncio.gather(*[c.post(f"{API}/auth/signout", headers=h) for _ in range(3)])
        seq = [await c.post(f"{API}/auth/signout", headers=h) for _ in range(2)]
        slow = [asyncio.ensure_future(slow_socket(attacker)) for _ in range(64)]
        await asyncio.sleep(0.3)
        lat, codes = [], []
        for _ in range(40):
            t = time.perf_counter()
            codes.append((await c.get(f"{API}/auth/me", headers={**H, "Authorization": f"Bearer {user}"})).status_code)
            lat.append((time.perf_counter() - t) * 1000)
        ended = await asyncio.gather(*slow)
    return {
        "signout_same_key_x5": [r.status_code for r in burst + seq],
        "replayed": sum(r.headers.get("idempotent-replayed") == "true" for r in burst + seq),
        "slow_sockets": 64, "slow_answers": sorted({s for s, _ in ended}),
        "slow_max_s": max(t for _, t in ended),
        "normal_me": {"n": 40, "served": codes.count(200), "shed_503": codes.count(503),
                      "p95_ms": round(statistics.quantiles(lat, n=20)[18], 1)},
    }


if __name__ == "__main__":
    _, s1 = make_account("t11r2s", ["ios"])
    _, s2 = make_account("t11r2a", ["ios"])
    _, s3 = make_account("t11r2u", ["ios"])
    print(json.dumps(asyncio.run(main(s1[0][1], s2[0][1], s3[0][1])), indent=1))
