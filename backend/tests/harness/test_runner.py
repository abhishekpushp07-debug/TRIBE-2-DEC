"""Harness self-tests: status mapping, control detection, exit codes, and full runs."""
import asyncio
import json
import subprocess
import sys
from pathlib import Path

import pytest

from core import (CONTROL, EXPECTED_DENIAL, MISSING_ACCESS, PASSED, SELFTEST, SELFTEST_MSG, STATUSES,
                  TEST_FAILURE, UNKNOWN, Check, ExpectedDenial, MissingAccess, Result, execute_check,
                  exit_code, selftest_result)

RUN = Path(__file__).resolve().parent / "run.py"
# T14-R1: every harness run takes the exclusive quiet-db lock itself (run.py), so "db.writes_confined" is proved with no
# other test running; these tests hold no lock of their own so that the child's lock never waits on its parent.
pytestmark = pytest.mark.quiet_db_subprocess
BACKEND = Path(__file__).resolve().parents[2]


class Ctx:
    profile = "read-only"


def _status(fn, profiles=("read-only", "synthetic-write")):
    return asyncio.run(execute_check(Check("t", fn, profiles), Ctx())).status


def test_exactly_five_statuses():
    assert STATUSES == ("passed", "test failure", "expected denial", "missing access", "unknown behaviour")


def test_outcome_mapping():
    async def ok(_):
        return "fine"

    async def wrong(_):
        assert False

    async def denied(_):
        raise ExpectedDenial("x")

    async def no_access(_):
        raise MissingAccess("x")

    async def boom(_):
        raise RuntimeError("x")

    assert _status(ok) == PASSED
    assert _status(wrong) == TEST_FAILURE
    assert _status(denied) == EXPECTED_DENIAL
    assert _status(no_access) == MISSING_ACCESS
    assert _status(boom) == UNKNOWN


def test_not_executed_is_never_passed():
    async def ok(_):
        return "would pass"

    assert _status(ok, profiles=("synthetic-write",)) == MISSING_ACCESS


def test_selftest_and_exit_codes():
    good = Result(CONTROL, TEST_FAILURE, 0)
    assert selftest_result(good).status == PASSED
    broken = selftest_result(Result(CONTROL, PASSED, 0))
    assert broken.status == TEST_FAILURE and SELFTEST_MSG in broken.detail
    assert selftest_result(None).status == TEST_FAILURE
    st = selftest_result(good)
    assert exit_code([good, st]) == 0
    assert exit_code([good, broken]) == 2
    assert exit_code([good, st], hygiene_ok=False) == 3
    assert exit_code([good, st, Result("x", UNKNOWN, 0)]) == 1
    assert exit_code([good, st, Result("x", MISSING_ACCESS, 0), Result("y", EXPECTED_DENIAL, 0)]) == 0
    assert SELFTEST == "selftest.control_detected"


def _run(tmp_path, *args):
    p = subprocess.run([sys.executable, str(RUN), "--runs-dir", str(tmp_path), *args],
                       cwd=BACKEND, capture_output=True, text=True, timeout=120)
    files = sorted(tmp_path.glob("run_*.json"))
    return p, json.loads(files[-1].read_text()) if files else None


def test_full_read_only_run(tmp_path):
    p, rec = _run(tmp_path, "--profile", "read-only")
    by = {c["name"]: c["status"] for c in rec["checks"]}
    assert by[CONTROL] == TEST_FAILURE and by[SELFTEST] == PASSED
    assert by["db.writes_confined"] == PASSED
    assert by["synthetic.status_post_parity"] == MISSING_ACCESS
    assert all(c["status"] in STATUSES for c in rec["checks"])
    for k in ("run_id", "started_utc", "ended_utc", "commit", "profile"):
        assert rec[k]
    assert p.returncode == rec["exit_code"] == 0, p.stdout


def test_broken_control_fails_the_run(tmp_path):
    p, rec = _run(tmp_path, "--profile", "read-only", "--self-test-break-control")
    assert p.returncode == 2
    assert SELFTEST_MSG in p.stdout
    assert rec["verdict"] == "failed"


class _FakeMongo:
    def __init__(self, writes, dbs):
        self._top = {"note": "x", **{ns: {"insert": {"count": i}, "update": {"count": u}, "remove": {"count": r}}
                                     for ns, (i, u, r) in writes.items()}}
        self._dbs = dbs
        self.admin = self

    def command(self, name):
        return {"totals": self._top}

    def list_database_names(self):
        return self._dbs


def test_read_only_write_detection():
    import checks

    class C:
        profile = "read-only"
        harness_db = None

    ctx = C()
    ctx.before = checks.confinement_snapshot(_FakeMongo({"appdb.things": (0, 0, 0)}, ["appdb"]))
    ctx.mongo = _FakeMongo({"appdb.things": (1, 0, 0)}, ["appdb"])
    assert asyncio.run(execute_check(Check("db.writes_confined", checks.db_writes_confined), ctx)).status == TEST_FAILURE
    ctx.mongo = _FakeMongo({"appdb.things": (0, 0, 0)}, ["appdb", "tribe_harness_x"])
    assert asyncio.run(execute_check(Check("db.writes_confined", checks.db_writes_confined), ctx)).status == TEST_FAILURE
    ctx.mongo = _FakeMongo({"appdb.things": (0, 0, 0)}, ["appdb"])
    assert asyncio.run(execute_check(Check("db.writes_confined", checks.db_writes_confined), ctx)).status == PASSED


def test_write_guard():
    import pytest
    import checks

    assert checks.harness_db_name("tribe_harness_abc_1") == "tribe_harness_abc_1"
    for bad in ("test_database", "tribe_harness_", "tribe_harness_X", "xtribe_harness_a", "", "tribe_harness_a.b"):
        with pytest.raises(PermissionError):
            checks.harness_db_name(bad)
