"""The perf profile at the release cut (T18-R2, D-67).

The real-time surge measurements (marker `perf`: T14 P2 JRN-20 Q-3, T15 P5 Q-3, the T14 JRN-20 e1 check and the
T14 P1 Q-5/Q-8 10,000-event replay) are left out of the default suite. Their wall-clock Musts (notice p95 < 5 s) are
unchanged, but on a shared preview host they measure the neighbours as much as the code. The candidate step runs
them here instead:

- **Preview's workers paused (T18-R3, D-70):** the whole gate holds the T13 pause lock (`/tmp/t13_preview_pause.lock`,
  the same lock the e1 checks take, D-49) and pauses every preview worker kind (`ops pause --kind all`, operator
  `E1-perf-gate`, audited) so preview's live relay, consumers, projection, erasure loop and sweeper don't share
  mongod with the surge. The D-69 probe: JRN-20 had 18/18 clean surges paused, against 1 stalled surge in 3 unpaused.
  It resumes in `finally`, whether a pass fails, raises or is interrupted, and the manifest records
  `workers_paused: true`.
- **Calm machine first:** before every pass, the 1-minute load average per CPU must be at most `CALM_LOAD_PER_CPU`,
  and no other backend pytest session may hold the session lock (the pass would exit 4).
- **Three passes, all green (`PASSES`):** `python -m pytest -q -p no:cacheprovider -m perf`, one after another.
- **Anything else refuses the cut:** a busy machine, a failed or interrupted pass, or fewer than 3 passes. The result
  (load before each pass, exit code, pytest summary line) goes into the candidate manifest under `perf`.

    python -m modules.platform_release.perf          # the gate on its own (prints the result; exit 2 = refused)
"""
from __future__ import annotations

import fcntl
import json
import os
import re
import subprocess
import sys
from contextlib import contextmanager
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2]
PASSES = 3
CALM_LOAD_PER_CPU = 0.25
PASS_TIMEOUT_S = 1800
COMMAND = [sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", "-m", "perf"]
OPERATOR = "E1-perf-gate"
PAUSE_LOCK = "/tmp/t13_preview_pause.lock"


class Refused(RuntimeError):
    pass


def calm() -> tuple[bool, float]:
    """(calm, load per CPU) from the 1-minute load average."""
    per_cpu = round(os.getloadavg()[0] / (os.cpu_count() or 1), 3)
    return per_cpu <= CALM_LOAD_PER_CPU, per_cpu


def run_pass() -> tuple[int, str]:
    """One perf pass in a fresh process. Returns (exit code, the pytest summary line)."""
    env = {k: v for k, v in os.environ.items() if k != "TRIBE_PYTEST_SESSION"}  # never nested inside another session
    try:
        r = subprocess.run(COMMAND, cwd=BACKEND, env=env, capture_output=True, text=True, timeout=PASS_TIMEOUT_S)
    except subprocess.TimeoutExpired:
        return -1, "timed out"
    lines = [ln for ln in r.stdout.splitlines() if re.search(r"\b(passed|failed|error)", ln)]
    return r.returncode, (lines[-1].strip() if lines else (r.stdout + r.stderr).strip()[-200:])


def _ops(*args: str) -> None:
    r = subprocess.run([sys.executable, "-m", "modules.platform_events.ops", *args], cwd=BACKEND, capture_output=True,
                       text=True, timeout=60)
    if r.returncode != 0:
        raise Refused(f"perf: `ops {args[0]}` failed: {r.stderr.strip()[-200:]}")


def pause_workers() -> None:
    _ops("pause", "--kind", "all", "--operator", OPERATOR, "--reason", "perf gate: preview workers paused for the passes")


def resume_workers() -> None:
    _ops("resume", "--kind", "all", "--operator", OPERATOR, "--reason", "perf gate done: preview workers resumed")


@contextmanager
def preview_workers_paused(pause=pause_workers, resume=resume_workers, lock_path: str = PAUSE_LOCK):
    """Hold the T13 pause lock for the whole block, pause every preview worker kind, and resume in `finally`."""
    lock = open(lock_path, "w")  # noqa: SIM115 - held for the whole gate
    fcntl.flock(lock, fcntl.LOCK_EX)
    try:
        try:
            pause()
            yield
        finally:
            resume()
    finally:
        lock.close()


def gate(runner=run_pass, calm_check=calm, passes: int = PASSES, paused=preview_workers_paused) -> dict:
    """Run the perf profile `passes` times on a calm machine with preview's workers paused; raise Refused unless
    every pass is green. The workers are resumed however the gate ends."""
    results = []
    with paused():
        for n in range(1, passes + 1):
            ok, load = calm_check()
            if not ok:
                raise Refused(f"perf: the machine is not calm before pass {n} (load per CPU {load} > {CALM_LOAD_PER_CPU})")
            code, summary = runner()
            results.append({"pass": n, "load_per_cpu": load, "exit": code, "summary": summary})
            if code != 0 or "failed" in summary or " passed" not in f" {summary}":
                raise Refused(f"perf: pass {n} of {passes} is not green ({summary})")
    return {"profile": "perf", "required": passes, "passed": len(results), "workers_paused": True,
            "pause_operator": OPERATOR, "results": results}


def main() -> int:
    try:
        out = gate()
    except Refused as e:
        print(f"refused: {e}", file=sys.stderr)
        return 2
    print(json.dumps(out, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
