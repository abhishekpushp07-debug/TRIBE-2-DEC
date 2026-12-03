"""Harness core: the five statuses, check outcome mapping, control self-test and exit code.

Kept apart from run.py so checks and the runner share one set of classes.
"""
from __future__ import annotations

import re
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Awaitable, Callable

HERE = Path(__file__).resolve().parent
BACKEND = HERE.parents[1]
REPO = BACKEND.parent

PASSED = "passed"
TEST_FAILURE = "test failure"
EXPECTED_DENIAL = "expected denial"
MISSING_ACCESS = "missing access"
UNKNOWN = "unknown behaviour"
STATUSES = (PASSED, TEST_FAILURE, EXPECTED_DENIAL, MISSING_ACCESS, UNKNOWN)

PROFILES = ("read-only", "synthetic-write")
CONTROL = "control.deliberate_wrong_assertion"
SELFTEST = "selftest.control_detected"
SELFTEST_MSG = "harness self-test failed: control not detected"
HYGIENE_MSG = "evidence contains a secret or personal data"


class MissingAccess(Exception):
    """The check could not run: profile, network or credential not available."""


class ExpectedDenial(Exception):
    """The system refused, exactly as the check expected."""


@dataclass
class Check:
    name: str
    fn: Callable[[object], Awaitable[str | None]]
    profiles: tuple[str, ...] = field(default=PROFILES)


@dataclass
class Result:
    name: str
    status: str
    duration_ms: float
    detail: str = ""


_URL = re.compile(r"[a-z][a-z0-9+.-]*://\S+", re.I)


def scrub(text: str) -> str:
    """Details never carry URLs or values. Uses the hygiene redactor when it is present."""
    try:
        from modules.platform_evidence.hygiene import redact  # noqa: PLC0415
        text = redact(text)
    except ImportError:
        pass
    return _URL.sub("<url>", text)[:300]


async def execute_check(check: Check, ctx) -> Result:
    """Map an outcome to exactly one of the five statuses. Not executed is never passed."""
    if ctx.profile not in check.profiles:
        return Result(check.name, MISSING_ACCESS, 0.0, f"not executed: needs profile {'/'.join(check.profiles)}")
    t0 = time.perf_counter()
    try:
        detail = await check.fn(ctx)
        status = PASSED
    except AssertionError as e:
        status, detail = TEST_FAILURE, str(e) or "assertion failed"
    except ExpectedDenial as e:
        status, detail = EXPECTED_DENIAL, str(e)
    except MissingAccess as e:
        status, detail = MISSING_ACCESS, str(e)
    except Exception as e:  # anything unexpected is unknown, never passed
        status, detail = UNKNOWN, f"{type(e).__name__}: {e}"
    ms = round((time.perf_counter() - t0) * 1000, 1)
    return Result(check.name, status, ms, scrub(detail or ""))


def selftest_result(control: Result | None) -> Result:
    if control is not None and control.status == TEST_FAILURE:
        return Result(SELFTEST, PASSED, 0.0, "control reported test failure as designed")
    got = control.status if control else "absent"
    return Result(SELFTEST, TEST_FAILURE, 0.0, f"{SELFTEST_MSG} (control status: {got})")


def exit_code(results: list[Result], hygiene_ok: bool = True) -> int:
    by = {r.name: r for r in results}
    if by.get(SELFTEST) is None or by[SELFTEST].status != PASSED:
        return 2
    if not hygiene_ok:
        return 3
    bad = [r for r in results if r.name != CONTROL and r.status in (TEST_FAILURE, UNKNOWN)]
    return 1 if bad else 0
