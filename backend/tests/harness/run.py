#!/usr/bin/env python3
"""Tribe evidence harness: one command, two profiles, honest statuses.

Run from /app/backend:
    python tests/harness/run.py --profile read-only
    python tests/harness/run.py --profile synthetic-write

Options:
    --self-test-break-control  make the control check pass on purpose. The run must then fail
                               with "harness self-test failed: control not detected" (JRN-5).
    --runs-dir PATH            where the run file goes (default: <repo>/docs/evidence/tribe/runs).

Exit codes: 0 all good · 1 a check reported "test failure" or "unknown behaviour" ·
            2 harness self-test failed · 3 evidence hygiene failed.
Design record: docs/decisions/0001-evidence-harness-design.md.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import platform
import secrets
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
for _p in (str(HERE.parents[1]), str(HERE)):  # backend root (for modules.*) and this folder
    if _p not in sys.path:
        sys.path.insert(0, _p)

import checks  # noqa: E402
from core import (CONTROL, HYGIENE_MSG, PASSED, PROFILES, REPO, SELFTEST, SELFTEST_MSG,  # noqa: E402
                  STATUSES, Result, execute_check, exit_code, selftest_result)

RUN_SCHEMA = "tribe-harness-run/1"
DEFAULT_RUNS_DIR = REPO / "docs" / "evidence" / "tribe" / "runs"
BOUNDARY = ["backend/tests/harness", "backend/modules/platform_evidence", "backend/server.py"]


def _git(*args: str) -> str:
    return subprocess.run(["git", "-C", str(REPO), *args], capture_output=True, text=True).stdout.strip()


def commit_info() -> dict:
    dirty = [ln for ln in _git("status", "--porcelain", "--", *BOUNDARY).splitlines() if ln.strip()]
    return {"head": _git("rev-parse", "HEAD"), "branch": _git("branch", "--show-current"),
            "boundary_dirty_paths": len(dirty)}


def utc() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


async def run(profile: str, break_control: bool, runs_dir: Path) -> tuple[int, Path]:
    started = utc()
    t0 = time.perf_counter()
    run_id = "run_" + datetime.now(timezone.utc).strftime("%Y%m%dt%H%M%Sz") + "_" + secrets.token_hex(3)
    ctx = checks.Context(profile=profile, run_id=run_id, break_control=break_control)
    results: list[Result] = []
    try:
        await ctx.open()
        for check in checks.CHECKS:
            results.append(await execute_check(check, ctx))
            if check.name == CONTROL:
                results.append(selftest_result(results[-1]))
    finally:
        await ctx.close()
    for check in checks.FINAL_CHECKS:  # after clean-up: confinement and drop proofs
        results.append(await execute_check(check, ctx))

    record = {
        "schema": RUN_SCHEMA,
        "run_id": run_id,
        "profile": profile,
        "self_test_break_control": break_control,
        "started_utc": started,
        "ended_utc": utc(),
        "duration_ms": round((time.perf_counter() - t0) * 1000, 1),
        "commit": commit_info(),
        "runtime": {"python": platform.python_version()},
        **ctx.extra_record(),
        "checks": [r.__dict__ for r in results],
        "summary": {s: sum(r.status == s for r in results) for s in STATUSES},
    }
    runs_dir.mkdir(parents=True, exist_ok=True)
    out = runs_dir / f"{run_id}.json"
    out.write_text(json.dumps(record, indent=2) + "\n")
    record["hygiene"] = checks.evidence_hygiene(out)  # scans evidence incl. this file
    code = exit_code(results, record["hygiene"]["result"] != "failed")
    record["exit_code"] = code
    record["verdict"] = "passed" if code == 0 else "failed"
    out.write_text(json.dumps(record, indent=2) + "\n")
    _print(record, out)
    return code, out


def _print(record: dict, out: Path) -> None:
    for c in record["checks"]:
        print(f"{c['status']:<16} {c['duration_ms']:>8.1f} ms  {c['name']}" + (f"  · {c['detail']}" if c["detail"] else ""))
    print("summary:", json.dumps(record["summary"]))
    h = record["hygiene"]
    print(f"hygiene: {h['result']} ({h.get('files_scanned', 0)} files)")
    if h["result"] == "failed":
        print(HYGIENE_MSG)
        for hit in h.get("hits", []):
            print(f"  {hit['file']}:{hit['line']}  {hit['kind']}")
    if any(c["name"] == SELFTEST and c["status"] != PASSED for c in record["checks"]):
        print(SELFTEST_MSG)
    shown = out.relative_to(REPO) if out.is_relative_to(REPO) else out
    print(f"run file: {shown}")
    print(f"exit {record['exit_code']} · {record['duration_ms']} ms · profile {record['profile']}")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--profile", choices=PROFILES, required=True)
    ap.add_argument("--self-test-break-control", action="store_true")
    ap.add_argument("--runs-dir", type=Path, default=DEFAULT_RUNS_DIR)
    a = ap.parse_args(argv)
    from quiet_db import quiet_db  # noqa: PLC0415 - script-relative import, like the other harness modules

    with quiet_db():
        code, _ = asyncio.run(run(a.profile, a.self_test_break_control, a.runs_dir.resolve()))
    return code


if __name__ == "__main__":
    sys.exit(main())
