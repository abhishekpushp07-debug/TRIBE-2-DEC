"""Evidence tool (Tribe 6 P4, Q-2, JRN-7): timed canary-halt rehearsals on preview, through the public URL.

  python -m modules.platform_release.canary_timing [--runs 3] > timing.json

Each run does the following:
1. Opens a canary of `platform.flag_probe` for a fresh campus A.
2. Sends traffic for A and for a fresh campus B, which is never enabled, to the canary test route, about 4 requests a
   second each.
3. After a healthy period, injects the synthetic 5xx fault.
4. Measures the seconds until A's route answers 404, because the in-process minute job has halted the cohort.
5. Checks the canary-halt audit entry, and that B never saw a 200.

The fault is cleared after every run. The cohort rules expire within an hour.
"""
from __future__ import annotations

import argparse
import json
import os
import secrets
import sys
import threading
import time
from pathlib import Path

import httpx
from dotenv import dotenv_values, load_dotenv

from . import canary
from .common import utc_iso

ROOT = Path(__file__).resolve().parents[3]
load_dotenv(ROOT / "backend" / ".env")
PUBLIC = dotenv_values(ROOT / "mobile" / ".env")["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
PATH = "/api/v1/release/test/canary"


def one(i: int, healthy_s: float) -> dict:
    sdb, tag = canary._sync_db(), secrets.token_hex(2).upper()
    a, b = f"CAMPUS_T6A{i}_{tag}", f"CAMPUS_T6B{i}_{tag}"
    cid = canary.open_canary(sdb, "platform.flag_probe", "campus", [a], "t6-rehearsal",
                             f"Q-2 rehearsal {i}", hours=1)
    seen = {"a": [], "b": []}
    stop = threading.Event()

    def traffic(campus, slot):
        with httpx.Client(base_url=PUBLIC, timeout=10) as c:
            while not stop.is_set():
                try:
                    r = c.get(PATH, headers={"x-tribe-app-version": "1.0.0", "x-tribe-campus": campus})
                    seen[slot].append((time.time(), r.status_code))
                except httpx.HTTPError:
                    pass
                time.sleep(0.25)

    threads = [threading.Thread(target=traffic, args=(a, "a"), daemon=True),
               threading.Thread(target=traffic, args=(b, "b"), daemon=True)]
    for t in threads:
        t.start()
    time.sleep(healthy_s)
    canary.set_fault(sdb, "platform.flag_probe", "5xx", "t6-rehearsal")
    t0, t_off = time.time(), None
    while time.time() - t0 < 180:
        recent = [s for ts, s in seen["a"] if ts > t0]
        if recent and recent[-1] == 404:
            t_off = next(ts for ts, s in seen["a"] if ts > t0 and s == 404)
            break
        time.sleep(0.2)
    stop.set()
    for t in threads:
        t.join(timeout=15)
    canary.set_fault(sdb, "platform.flag_probe", "off", "t6-rehearsal")
    c = sdb.release_canaries.find_one({"_id": cid})
    audit = sdb.flags_audit.find_one({"operator": "canary-halt", "match": a})
    return {"run": i, "canary_id": cid, "seconds_fault_to_off": None if t_off is None else round(t_off - t0, 1),
            "fault_utc": utc_iso(), "state": c["state"], "halt_reason": c.get("halt_reason"),
            "audit_entry": bool(audit), "a_codes": sorted({s for _, s in seen["a"]}),
            "b_codes": sorted({s for _, s in seen["b"]}), "b_ever_200": any(s == 200 for _, s in seen["b"]),
            "requests": {"a": len(seen["a"]), "b": len(seen["b"])}}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--runs", type=int, default=3)
    ap.add_argument("--healthy-s", type=float, default=8.0)
    a = ap.parse_args(argv)
    runs = [one(i + 1, a.healthy_s) for i in range(a.runs)]
    secs = [r["seconds_fault_to_off"] for r in runs]
    ok = all(s is not None and s <= 120 for s in secs) and all(r["audit_entry"] and not r["b_ever_200"] for r in runs)
    print(json.dumps({"runs": runs, "worst_seconds": None if None in secs else max(secs), "must_120s": ok,
                      "plan_60s": ok and max(secs) <= 60}, indent=1))
    return 0 if ok else 1


if __name__ == "__main__":
    os.environ.setdefault("PYTHONUNBUFFERED", "1")
    sys.exit(main())
