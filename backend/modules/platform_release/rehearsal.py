"""Disable-and-roll-back rehearsal (Tribe 6 P5, CS-203, REQ-14/REQ-15, JRN-8).

  python -m modules.platform_release.rehearsal > rehearsal.json

The rehearsal runs on the real repository. All requests go through the public preview URL.
1. **Freeze.** Write the `T6-DUMMY` freeze (owns the dummy module and the route declarations).
2. **Commit the pocket.** Write and commit a dummy pocket: two guarded routes under `/api/v1/release/test/dummy`.
   They are behind `platform.flag_probe`, and POST writes one row.
3. **Prove it runs.** Turn the flag on for a fresh campus and prove GET answers 200 and POST writes one row.
4. **Turn it off.** Turn the flag off and prove both routes answer the RFC 9457 404 with zero writes.
5. **Revert.** Forward `git revert` the dummy commit. A new commit, never a history rewrite.
6. **Re-run every saved check.** Harness read-only (0) and break-control (2), the full backend suite, the freeze
   check of the dummy pocket, the compatibility replay against the last candidate, and the mobile tests.
7. **Prove history.** The dummy commit is still an ancestor of HEAD, and the branch reflog has no reset, rebase or
   amend.

REQ-15: no step deletes a migration (there are none) or rewrites history. `tests/test_rehearsal.py` checks that no
history-rewriting git command appears in this package.
"""
from __future__ import annotations

import json
import secrets
import subprocess
import sys
import time
from pathlib import Path

import httpx
from dotenv import dotenv_values, load_dotenv

from .common import REPO, git, utc_iso

BACKEND = REPO / "backend"
load_dotenv(BACKEND / ".env")
PUBLIC = dotenv_values(REPO / "mobile" / ".env")["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
OUT_ROOT = REPO / "docs" / "evidence" / "tribe" / "phase-006" / "pockets"
DUMMY = BACKEND / "modules" / "platform_release" / "dummy_pocket.py"
ROUTES = BACKEND / "tests" / "harness" / "added_routes.py"
PATH = "/api/v1/release/test/dummy"
PY = sys.executable

DUMMY_SRC = '''"""T6-DUMMY: a throwaway pocket for the rollback rehearsal (Tribe 6 P5). Reverted by the rehearsal itself."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends

from modules.platform_flags import store
from modules.platform_flags.guard import FlagRoute, require_flag

router = APIRouter(prefix="/test/dummy", route_class=FlagRoute)


@router.get("", include_in_schema=False, dependencies=[Depends(require_flag("platform.flag_probe"))])
async def dummy_read():
    return {"ok": True, "pocket": "T6-DUMMY"}


@router.post("", include_in_schema=False, dependencies=[Depends(require_flag("platform.flag_probe"))])
async def dummy_write():
    await store.db().release_dummy_writes.insert_one({"at": datetime.now(timezone.utc)})
    return {"ok": True, "wrote": 1}
'''
ROUTE_LINE = ('    Added("/api/v1/release/test/dummy", frozenset({"GET", "POST"}), False, '
              '"T6-DUMMY rollback rehearsal (reverted) · docs/decisions/0008"),\n')
ANCHOR = '    Added("/api/v1/release/test/canary",'


def sh(*cmd, cwd=BACKEND, timeout=280) -> tuple[int, str]:
    p = subprocess.run(list(cmd), cwd=cwd, capture_output=True, text=True, timeout=timeout)
    lines = (p.stdout + p.stderr).strip().splitlines()
    summary = next((ln for ln in reversed(lines) if " passed" in ln or " failed" in ln), lines[-1] if lines else "")
    return p.returncode, summary


def wait_for(fn, timeout=60.0) -> float:
    t0 = time.time()
    while time.time() - t0 < timeout:
        if fn():
            return round(time.time() - t0, 1)
        time.sleep(0.5)
    raise TimeoutError("condition not reached")


def main() -> int:
    from modules.platform_flags import cli as fl
    from pymongo import MongoClient
    import os
    sdb = MongoClient(os.environ["MONGO_URL"], tz_aware=True)[os.environ.get("FLAGS_DB_NAME") or os.environ["DB_NAME"]]
    if git("status", "--porcelain", "--untracked-files=no", "--", "backend", "mobile", "frontend"):
        print("refused: commit code changes first", file=sys.stderr)
        return 2
    rec: dict = {"started_utc": utc_iso(), "steps": []}
    step = lambda name, **kw: rec["steps"].append({"step": name, **kw})  # noqa: E731
    campus = f"CAMPUS_T6D_{secrets.token_hex(2).upper()}"
    hv = {"x-tribe-app-version": "1.0.0", "x-tribe-campus": campus}
    c = httpx.Client(base_url=PUBLIC, timeout=15)
    is_problem_404 = lambda r: r.status_code == 404 and r.headers.get("content-type", "").startswith("application/problem+json")  # noqa: E731

    # 1-2 freeze + dummy pocket commit
    from .freeze import check as freeze_check, start as freeze_start
    freeze_start("T6-DUMMY", ["backend/modules/platform_release/dummy_pocket.py", "backend/tests/harness/added_routes.py"],
                 ["Tribe 5 flags: platform.flag_probe"], ["none (hidden test routes)"],
                 ["flag off -> 404 with zero writes", "forward revert", "saved checks pass"], out_root=OUT_ROOT)
    routes_digest = lambda: c.get("/api/v1/release").json()["routes_digest"]  # noqa: E731  REQ-28: full route table
    digest_before = routes_digest()  # read by the "route gone" step after the revert
    DUMMY.write_text(DUMMY_SRC)
    ROUTES.write_text(ROUTES.read_text().replace(ANCHOR, ROUTE_LINE + ANCHOR, 1))
    git("add", str(DUMMY), str(ROUTES))
    git("commit", "-q", "-m", "T6-DUMMY: dummy pocket for the rollback rehearsal (guarded, flag off)", "--", str(DUMMY), str(ROUTES))
    dummy = git("rev-parse", "HEAD")
    step("dummy pocket committed", commit=dummy[:7], freeze=freeze_check("T6-DUMMY", head=dummy, out_root=OUT_ROOT)["result"])
    step("deployed (reload) and off by default", seconds=wait_for(lambda: is_problem_404(c.get(PATH, headers=hv))))

    # 3 on for one campus
    fl.set_rule(sdb, "platform.flag_probe", "campus", campus, True, "t6-rehearsal", "P5 rollback rehearsal", expires_in="10m")
    wait_for(lambda: c.get(PATH, headers=hv).status_code == 200, 10)
    before = sdb.release_dummy_writes.count_documents({})
    pr = c.post(PATH, headers=hv)
    step("flag on: works", get=200, post=pr.status_code, writes=sdb.release_dummy_writes.count_documents({}) - before)

    # 4 off -> 404, zero writes
    t0 = time.time()
    fl.set_rule(sdb, "platform.flag_probe", "campus", campus, False, "t6-rehearsal", "P5 rollback: disable", expires_in="1d")
    wait_for(lambda: is_problem_404(c.get(PATH, headers=hv)), 10)
    off_s = round(time.time() - t0, 1)
    before = sdb.release_dummy_writes.count_documents({})
    posts = [c.post(PATH, headers=hv) for _ in range(5)]
    step("flag off: guarded 404 with zero writes", seconds_to_off=off_s, get_problem_404=is_problem_404(c.get(PATH, headers=hv)),
         post_problem_404=all(is_problem_404(r) for r in posts),
         writes=sdb.release_dummy_writes.count_documents({}) - before)

    # 5 forward revert
    git("revert", "--no-edit", dummy)
    revert = git("rev-parse", "HEAD")
    step("forward revert committed", commit=revert[:7], subject=git("log", "-1", "--format=%s"),
         dummy_still_ancestor=subprocess.run(["git", "merge-base", "--is-ancestor", dummy, revert], cwd=REPO).returncode == 0)
    # A gone route and a flag-off route give the same canonical 404 (T8-C2, D-33), so the shape can't tell them
    # apart: the route is gone when the served route table's digest is back to its value before the dummy commit.
    step("reverted code served (route gone)", seconds=wait_for(lambda: routes_digest() == digest_before))

    # 6 every earlier saved check
    checks = {}
    checks["harness_read_only"] = sh(PY, "tests/harness/run.py", "--profile", "read-only", "--runs-dir", "/tmp/t6/rehearsal-runs")[0]
    checks["harness_break_control"] = sh(PY, "tests/harness/run.py", "--profile", "read-only", "--self-test-break-control",
                                         "--runs-dir", "/tmp/t6/rehearsal-runs")[0]
    code, last = sh(PY, "-m", "pytest", "-p", "no:cacheprovider", "-q")
    checks["backend_suite"] = {"exit": code, "summary": last}
    checks["freeze_T6"] = sh(PY, "-m", "modules.platform_release.freeze", "check", "T6", "--out-root", str(OUT_ROOT))[0]
    code, _ = sh(PY, "-m", "modules.platform_release.contract", "check", "--against", "T6-C1", "--target", PUBLIC)
    checks["compat_vs_T6-C1"] = code
    code, last = sh("node", "--import", "./src/flags/__tests__/ts-resolve.mjs", "--test", "src/**/__tests__/*.test.mjs",
                    cwd=REPO / "mobile")
    checks["mobile_tests"] = code
    step("saved checks after rollback", **checks)

    # 7 history
    reflog = git("reflog", "show", "--format=%gs", "-n", "20", "main")
    rec["history"] = {"rewrites_in_recent_reflog": [s for s in reflog.splitlines()
                                                    if s.startswith(("reset", "rebase", "commit (amend)"))],
                      "dummy": dummy[:7], "revert": revert[:7]}
    rec["ended_utc"] = utc_iso()
    ok = (checks["harness_read_only"] == 0 and checks["harness_break_control"] == 2 and checks["backend_suite"]["exit"] == 0
          and checks["freeze_T6"] == 0 and checks["compat_vs_T6-C1"] == 0 and checks["mobile_tests"] == 0
          and rec["steps"][3]["writes"] == 0 and not rec["history"]["rewrites_in_recent_reflog"])
    rec["result"] = "pass" if ok else "fail"
    print(json.dumps(rec, indent=1))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
