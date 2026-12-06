"""T11-P3 live probe on preview: 413, 429 + Retry-After (another actor unaffected), 300 actors behind one IP,
/me p95 through the full middleware stack. devhelp-style synthetic accounts (0 sink codes). Counts and statuses only."""
import asyncio
import json
import statistics
import sys
import time

import httpx

sys.path.insert(0, "/app/backend/e1_tests")
from devhelp import API, H, run  # noqa: E402
from modules.identity import accounts, sessions  # noqa: E402

NAT = "203.0.113.201"


def hdr(tok):
    return {**H, "Authorization": f"Bearer {tok}", "x-forwarded-for": NAT}


async def main(toks):
    async with httpx.AsyncClient(timeout=30) as c:
        big = await c.post(f"{API}/auth/email/verify", content=b'{"email":"' + b"x" * 20000 + b'"}',
                           headers={**H, "content-type": "application/json"})
        codes = []
        for i in range(0, 300, 50):
            codes += [r.status_code for r in await asyncio.gather(*[c.get(f"{API}/auth/me", headers=hdr(t))
                                                                    for t in toks[i:i + 50]])]
        lat = []
        for _ in range(40):
            t = time.perf_counter()
            await c.get(f"{API}/auth/me", headers=hdr(toks[2]))
            lat.append((time.perf_counter() - t) * 1000)
        greedy = []
        for _ in range(10):  # one actor, 500 calls in bursts of 50: well past its burst of 300
            greedy += await asyncio.gather(*[c.get(f"{API}/auth/me", headers=hdr(toks[0])) for _ in range(50)])
        neighbour = await c.get(f"{API}/auth/me", headers=hdr(toks[1]))
    first429 = next((r for r in greedy if r.status_code == 429), None)
    return {
        "413": [big.status_code, big.json().get("code"), big.headers.get("content-type")],
        "Q-6": {"actors": 300, "one_ip": True, "served": codes.count(200), "of": len(codes)},
        "429": {"greedy_429": sum(r.status_code == 429 for r in greedy),
                "first_429": [first429.status_code, first429.json().get("code"),
                              first429.headers.get("retry-after")] if first429 else None,
                "neighbour": neighbour.status_code},
        "me_p95_ms_live_40_calls": round(statistics.quantiles(lat, n=20)[18], 1),
    }


if __name__ == "__main__":
    async def make(d):  # one database client for all 300 (port budget)
        out = []
        for i in range(300):
            addr = f"t11p3n{i}-{time.time_ns()}" + chr(64) + "example.invalid"
            acc, _ = await accounts.resolve_or_create(d, "email_otp", addr, addr, True)
            out.append((await sessions.issue(d, acc, "web")).access_token)
        return out
    toks = run(make)
    print(json.dumps(asyncio.run(main(toks)), indent=1))
