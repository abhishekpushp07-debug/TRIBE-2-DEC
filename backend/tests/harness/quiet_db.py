"""One cross-process lock for "the database must be quiet" (testing iteration 7; T14-R1).

A read-only harness run proves that nothing was written while it ran, and MongoDB `top` counts writes from every
client. So it needs every other test in the parallel run to be stopped while it runs.

- **Shared lock (every test):** the root `conftest.py` holds this lock *shared* around every test, in every xdist
  worker.
- **Exclusive lock (`quiet_db()`):**
  - It is taken by a test marked `preview_quiet`: the read-only harness run, and the flag-gate check, which counts
    the real flags' audit.
  - It is also taken by suites that wrap their own writes in `quiet_db()`.
  - Holding it means no other test is running anywhere in the session.
- **Subprocess runs:** a test that starts a subprocess which takes the exclusive lock itself, such as
  `tests/harness/run.py`, is marked `quiet_db_subprocess`. That test holds no lock, so the child's exclusive lock
  excludes every other test and not its own parent.
- **Turnstile:** a waiting exclusive taker holds the turnstile, so new shared takers queue behind it and it can't be
  starved.
- **Converting:** a process that already holds the shared lock converts that same lock in place to exclusive and back
  again. It does not open a second lock, which would deadlock against itself. To convert, it first lets go of the
  shared lock and then queues at the turnstile, because no process may wait at the turnstile while holding the lock.
"""
from __future__ import annotations

import fcntl
import os
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path

LOCK_PATH = Path(tempfile.gettempdir()) / "tribe_harness_quiet_db.lock"
TURNSTILE = Path(tempfile.gettempdir()) / "tribe_harness_quiet_db.turnstile"
_shared: dict = {"fh": None}


WAIT_LIMIT_S = 600  # inside a pytest session, a wait this long means a test holds the lock and spawned this run


def _through_turnstile(fh, mode: int) -> None:
    with open(TURNSTILE, "a+") as t:
        fcntl.flock(t, fcntl.LOCK_EX)
        try:  # an exclusive taker waits here holding the turnstile; shared takers pass through
            if not os.environ.get("TRIBE_PYTEST_SESSION"):
                fcntl.flock(fh, mode)
                return
            end = time.monotonic() + WAIT_LIMIT_S
            while True:
                try:
                    fcntl.flock(fh, mode | fcntl.LOCK_NB)
                    return
                except BlockingIOError:
                    if time.monotonic() > end:
                        raise RuntimeError(
                            "quiet-db lock not free after 600 s: a test that runs tests/harness/run.py (or anything "
                            "that takes quiet_db) in a subprocess must be marked `quiet_db_subprocess`") from None
                    time.sleep(0.05)
        finally:
            fcntl.flock(t, fcntl.LOCK_UN)


@contextmanager
def quiet_db():
    held = _shared["fh"]
    if held is not None:  # this process holds the shared lock (root conftest): convert it in place
        if _shared.get("depth", 0) == 0:
            fcntl.flock(held, fcntl.LOCK_UN)  # never wait at the turnstile while holding the lock: that deadlocks
            _through_turnstile(held, fcntl.LOCK_EX)
        _shared["depth"] = _shared.get("depth", 0) + 1  # a nested quiet_db() stays exclusive until the outer one ends
        try:
            yield
        finally:
            _shared["depth"] -= 1
            if _shared["depth"] == 0:
                fcntl.flock(held, fcntl.LOCK_SH)
        return
    with open(LOCK_PATH, "a+") as fh:
        _through_turnstile(fh, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(fh, fcntl.LOCK_UN)


@contextmanager
def shared_writes():
    """Held around every test by the root conftest: any number of tests run side by side, but never alongside a
    `quiet_db()` holder."""
    fh = open(LOCK_PATH, "a+")  # noqa: SIM115 - held for the test
    _through_turnstile(fh, fcntl.LOCK_SH)
    _shared["fh"] = fh
    try:
        yield
    finally:
        _shared["fh"] = None
        fh.close()
