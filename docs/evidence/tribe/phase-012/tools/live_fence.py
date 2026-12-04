"""T12-P3 live probe on preview (JRN-6, Q-4, Q-5). It fences the Devices list with the operator CLI, while two other
accounts load Profile and Methods, then clears it. 5 timed runs. devhelp-style accounts (0 sink codes). Counts only."""
import asyncio
import json
import subprocess
import sys
import time

import httpx

sys.path.insert(0, "/app/backend/e1_tests")
from devhelp import API, H, make_account  # noqa: E402

CLI = [sys.executable, "-m", "modules.platform_api.fence"]


def cli(*args):
    subprocess.run([*CLI, *args, "--operator", "t12-live", "--reason", "T12-P3 live proof"], cwd="/app/backend",
                   check=True, capture_output=True)


async def until(c, h, want, limit=8.0):
    t0 = time.perf_counter()
    while time.perf_counter() - t0 < limit:
        r = await c.get(f"{API}/auth/devices", headers=h)
        if r.status_code == want:
            return round(time.perf_counter() - t0, 2), r
        await asyncio.sleep(0.05)
    return None, None


async def main(tok, load_toks):
    h = {**H, "Authorization": f"Bearer {tok}"}
    stop, load = asyncio.Event(), []
    async with httpx.AsyncClient(timeout=20) as c:
        async def hammer(t):
            while not stop.is_set():
                for p in ("/auth/me", "/auth/methods"):
                    load.append((await c.get(f"{API}{p}", headers={**H, "Authorization": f"Bearer {t}"})).status_code)
                await asyncio.sleep(0.15)
        workers = [asyncio.ensure_future(hammer(t)) for t in load_toks]
        runs = []
        for _ in range(5):
            t0 = time.perf_counter()
            await asyncio.to_thread(cli, "disable", "devices_list", "--expires-in", "10m")
            cmd = time.perf_counter() - t0
            on, r = await until(c, h, 503)
            code = r.json().get("code") if r is not None else None
            t1 = time.perf_counter()
            await asyncio.to_thread(cli, "clear", "devices_list")
            cmd2 = time.perf_counter() - t1
            off, _ = await until(c, h, 200)
            runs.append({"apply_s": round(cmd + on, 2) if on is not None else None, "code": code,
                         "retry_after": r.headers.get("retry-after") if r is not None else None,
                         "clear_s": round(cmd2 + off, 2) if off is not None else None})
        stop.set()
        await asyncio.gather(*workers)
    return {"runs": runs, "unfenced_requests": len(load), "unfenced_errors": sum(s != 200 for s in load)}


if __name__ == "__main__":
    _, a = make_account("t12p3live", ["ios"])
    loads = [make_account(f"t12p3load{i}", ["ios"])[1][0][1] for i in range(2)]
    print(json.dumps(asyncio.run(main(a[0][1], loads)), indent=1))
