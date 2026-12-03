"""P3 worker: a separate long-running process with a heartbeat and an in-process interval scheduler.

    python -m modules.platform_probe.worker --db tribe_probe_x --interval 5 --ticks 3 [--max-seconds 60]

Writes only to the given probe database: `worker_heartbeats` (every 0.5 s) and `scheduler_ticks`
({k, due_at, fired_at, drift_ms}). Exits by itself after the last tick or max-seconds (never orphaned for long).
"""
from __future__ import annotations

import argparse
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import dotenv_values
from pymongo import MongoClient

from .common import probe_db_name


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", required=True)
    ap.add_argument("--interval", type=float, default=5.0)
    ap.add_argument("--ticks", type=int, default=3)
    ap.add_argument("--max-seconds", type=float, default=60.0)
    a = ap.parse_args(argv)
    env = dotenv_values(Path(__file__).resolve().parents[2] / ".env")
    db = MongoClient(env["MONGO_URL"])[probe_db_name(a.db)]
    start = datetime.now(timezone.utc)
    t0 = time.monotonic()
    due = [start + timedelta(seconds=a.interval * (k + 1)) for k in range(a.ticks)]
    k, beat = 0, 0
    while k < a.ticks and time.monotonic() - t0 < a.max_seconds:
        now = datetime.now(timezone.utc)
        if now >= due[k]:
            db.scheduler_ticks.insert_one({"k": k, "due_at": due[k], "fired_at": now,
                                           "drift_ms": round((now - due[k]).total_seconds() * 1000, 1)})
            k += 1
        db.worker_heartbeats.insert_one({"pid": os.getpid(), "n": beat, "at": now})
        beat += 1
        time.sleep(0.5)
    return 0


if __name__ == "__main__":
    sys.exit(main())
