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
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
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


def run_pass() -> tuple[int, str, list[dict], str]:
    """One perf pass in a fresh process. Returns the exit code, pytest's last summary line, the per-test results
    (D-81: test id, outcome, seconds; no PII, ids only) and the junit file's hash, labelled `sha256:`."""
    with tempfile.TemporaryDirectory() as tmp:
        xml = Path(tmp) / "perf.xml"
        r = subprocess.run([sys.executable, "-m", "pytest", *COMMAND[3:], f"--junitxml={xml}"], cwd=BACKEND,
                           capture_output=True, text=True, timeout=PASS_TIMEOUT_S)
        lines = [ln for ln in r.stdout.splitlines() if ln.strip()]
        summary = lines[-1].strip() if lines else (r.stdout + r.stderr).strip()[-200:]
        if not xml.exists():
            return r.returncode, summary, [], ""
        raw = xml.read_bytes()
        return r.returncode, summary, tests_from_junit(raw), "sha256:" + hashlib.sha256(raw).hexdigest()


def tests_from_junit(raw: bytes) -> list[dict]:
    """Per-test results from a junit file: `{"test": "<file>::<name>", "outcome", "seconds"}`, in run order."""
    out = []
    for tc in ET.fromstring(raw).iter("testcase"):
        outcome = next((t for t in ("failure", "error", "skipped") if tc.find(t) is not None), "passed")
        path = (tc.get("classname") or "").replace(".", "/")
        out.append({"test": f"{path}.py::{tc.get('name')}", "outcome": outcome,
                    "seconds": round(float(tc.get("time") or 0), 2)})
    return out


def _ops(*args: str) -> None:
    r = subprocess.run([sys.executable, "-m", "modules.platform_events.ops", *args], cwd=BACKEND, capture_output=True,
                       text=True, timeout=60)
    if r.returncode != 0:
        raise Refused(f"perf: `ops {args[0]}` failed: {r.stderr.strip()[-200:]}")


def pause_kinds() -> tuple[str, ...]:
    """D-81: the pause set is every registered worker kind (`platform_events.leases.KINDS`), so a new kind can't be
    missed; `ops pause --kind all` expands to the same set."""
    from modules.platform_events import leases  # noqa: PLC0415
    return tuple(leases.KINDS)


def _status_paused() -> dict:
    r = subprocess.run([sys.executable, "-m", "modules.platform_events.ops", "status"], cwd=BACKEND, capture_output=True,
                       text=True, timeout=60)
    return json.loads(r.stdout).get("paused", {}) if r.returncode == 0 else {}


def pause_workers() -> None:
    _ops("pause", "--kind", "all", "--operator", OPERATOR, "--reason", "perf gate: preview workers paused for the passes")


def verify_paused(status=_status_paused) -> None:
    """D-81: refuse unless every registered kind reads paused once the pause is in."""
    st = status()
    left = sorted(k for k in pause_kinds() if not st.get(k))
    if left:
        raise Refused(f"perf: worker kinds still running after the pause: {left}")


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


def gate(runner=run_pass, calm_check=calm, passes: int = PASSES, paused=preview_workers_paused,
         record: Path | None = None, verify=None) -> dict:
    """Run the perf profile `passes` times on a calm machine with preview's workers paused; raise Refused unless
    every pass is green. The workers are resumed however the gate ends."""
    results = []
    with paused():
        (verify or (verify_paused if paused is preview_workers_paused else (lambda: None)))()
        for n in range(1, passes + 1):
            ok, load = calm_check()
            if not ok:
                raise Refused(f"perf: the machine is not calm before pass {n} (load per CPU {load} > {CALM_LOAD_PER_CPU})")
            code, summary, *more = runner()
            tests, junit = (more + [[], ""])[:2]
            results.append({"pass": n, "load_per_cpu": load, "exit": code, "summary": summary, "tests": tests,
                            **({"junit": junit} if junit else {})})
            if code != 0 or "failed" in summary or " passed" not in f" {summary}":
                _record(record, {"profile": "perf", "required": passes, "passed": n - 1, "refused_at_pass": n,
                                 "pause_kinds": list(pause_kinds()), "results": results})
                raise Refused(f"perf: pass {n} of {passes} is not green ({summary}); per test: "
                              + "; ".join(f"{t['test']} {t['outcome']} {t['seconds']}s" for t in tests))
    out = {"profile": "perf", "required": passes, "passed": len(results), "workers_paused": True,
           "pause_operator": OPERATOR, "pause_kinds": list(pause_kinds()), "results": results}
    _record(record, out)
    return out


def _record(path: Path | None, data: dict) -> None:
    """D-81: the refusal or success record, beside the manifest (per-test results, hashes labelled)."""
    if path is not None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data, indent=1) + "\n")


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
