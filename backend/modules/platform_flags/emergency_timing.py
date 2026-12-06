"""Evidence tool (P3/P5): emergency-off propagation across two backend instances, and /flags latency.

Instance 1 is the shared preview backend through its public URL. Instance 2 is a second `uvicorn server:app` on a
free local port, started and stopped here; the shared backend is never touched. Uses the app's real flag
collections through the CLI functions, with a throwaway campus (CAMPUS_T5PROBE) and a 10-minute override.
Run: python -m modules.platform_flags.emergency_timing
"""
from __future__ import annotations

import json
import os
import signal
import socket
import statistics
import subprocess
import sys
import time
from pathlib import Path

import httpx

from . import cli

BACKEND = Path(__file__).resolve().parents[2]
H = {"x-tribe-app-version": "1.0.0", "x-tribe-campus": "CAMPUS_T5PROBE"}
OP = "tribe5-evidence"


def _public() -> str:
    for line in (BACKEND.parent / "mobile" / ".env").read_text().splitlines():
        if line.startswith("EXPO_PUBLIC_BACKEND_URL="):
            return line.split("=", 1)[1].strip().strip('"')
    raise SystemExit("EXPO_PUBLIC_BACKEND_URL missing")


def _free_port() -> int:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


def _wait(urls, code, timeout=15.0) -> dict:
    t0, seen = time.monotonic(), {}
    with httpx.Client(timeout=5) as c:
        while len(seen) < len(urls) and time.monotonic() - t0 < timeout:
            for u in urls:
                if u not in seen and c.get(u + "/api/v1/flags/test/guarded", headers=H).status_code == code:
                    seen[u] = round(time.monotonic() - t0, 3)
            time.sleep(0.05)
    return seen


def main() -> int:
    db = cli._db()
    port = _free_port()
    inst2 = subprocess.Popen([sys.executable, "-m", "uvicorn", "server:app", "--host", "127.0.0.1", "--port", str(port)],
                             cwd=BACKEND, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    urls = [_public(), f"http://127.0.0.1:{port}"]
    out = {"instances": ["shared preview backend (public URL)", "second uvicorn instance (local port)"], "runs": []}
    try:
        time.sleep(4)
        cli.set_rule(db, "platform.flag_probe", "campus", "CAMPUS_T5PROBE", True, OP, "emergency timing", "10m")
        for _ in range(5):
            on = _wait(urls, 200)
            assert len(on) == 2, f"feature never came on everywhere: {on}"
            cli.emergency(db, True, OP, "timing run", key="platform.flag_probe")
            off = _wait(urls, 404)
            cli.emergency(db, False, OP, "timing run done", key="platform.flag_probe")
            out["runs"].append({"seconds_to_off": [off.get(u) for u in urls]})
        lat = []
        with httpx.Client(timeout=5) as c:
            for _ in range(200):
                t = time.perf_counter()
                c.get(urls[0] + "/api/v1/flags", headers=H)
                lat.append((time.perf_counter() - t) * 1000)
        lat.sort()
        out["flags_latency_public_ms"] = {"n": 200, "p50": round(statistics.median(lat), 1), "p95": round(lat[189], 1),
                                          "max": round(lat[-1], 1)}
    finally:
        cli.set_rule(db, "platform.flag_probe", "campus", "CAMPUS_T5PROBE", False, OP, "timing cleanup", "1m")
        os.killpg(inst2.pid, signal.SIGTERM)
    worst = max(x for r in out["runs"] for x in r["seconds_to_off"] if x is not None)
    out["worst_seconds_to_off"] = worst
    out["all_off_within_5s"] = all(x is not None and x <= 5 for r in out["runs"] for x in r["seconds_to_off"])
    print(json.dumps(out, indent=1))
    return 0 if out["all_off_within_5s"] else 1


if __name__ == "__main__":
    sys.exit(main())
