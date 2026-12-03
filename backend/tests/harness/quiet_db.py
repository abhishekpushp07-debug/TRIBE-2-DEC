"""One cross-process lock for "the database must be quiet" (testing iteration 7).

A read-only harness run proves that nothing was written while it ran, and MongoDB `top` counts writes from every
client. Test suites that write throwaway databases hold this lock while they write, and the read-only harness holds it
for the whole run, so a parallel pytest run cannot turn a correct proof into a false failure.
"""
from __future__ import annotations

import fcntl
import tempfile
from contextlib import contextmanager
from pathlib import Path

LOCK_PATH = Path(tempfile.gettempdir()) / "tribe_harness_quiet_db.lock"


@contextmanager
def quiet_db():
    with open(LOCK_PATH, "a+") as fh:
        fcntl.flock(fh, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(fh, fcntl.LOCK_UN)
