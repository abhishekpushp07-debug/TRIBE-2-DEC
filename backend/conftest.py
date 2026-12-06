"""Root pytest setup for the whole backend run: `tests/`, `e1_tests/` and `modules/*/tests` (T14-R1).

The one supported way to run them, together:

    cd /app/backend && python -m pytest -q -p no:cacheprovider

`pytest.ini` runs that with `-n 2 --dist loadscope`; see TESTING.md.

1. **One session at a time.** A second backend pytest session started while one is running (for example
   `pytest tests` in one shell and `pytest e1_tests` in another) stops at once with a message. The two share one
   preview backend and one MongoDB. A pytest run started from inside a running session, such as the release
   rehearsal's, inherits the owner mark and is allowed.
2. **The quiet-database lock.** Every test holds the lock from `tests/harness/quiet_db.py` shared. A test marked
   `preview_quiet` holds it exclusive, so nothing else runs while it does. A test marked `quiet_db_subprocess`
   holds nothing, because the harness run it starts takes the exclusive lock itself.
"""
import fcntl
import os
import sys
import tempfile
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parent
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))
from tests.harness.quiet_db import quiet_db, shared_writes  # noqa: E402

SESSION_LOCK = Path(tempfile.gettempdir()) / "tribe_backend_pytest_session.lock"
OWNER = "TRIBE_PYTEST_SESSION"
_session: dict = {}


def pytest_configure(config):
    config.addinivalue_line("markers", "preview_quiet: runs with no other test running (exclusive quiet-db lock)")
    config.addinivalue_line("markers", "load_isolated: a latency/throughput measurement; runs with no other test "
                                       "running (the same exclusive lock), so a neighbour's load is not measured (T15-R2)")
    config.addinivalue_line("markers", "perf: a real-time surge measurement (T18-R2, D-67). Deselected from the default "
                                       "suite; run as the perf profile (`-m perf`) on a calm machine, 3 of 3 at the cut")
    config.addinivalue_line("markers", "quiet_db_subprocess: holds no quiet-db lock; a subprocess it starts (the "
                                       "read-only harness) takes the exclusive lock itself")
    if os.environ.get("PYTEST_XDIST_WORKER") or os.environ.get(OWNER):
        return  # an xdist worker of this session, or a run nested inside it
    fh = open(SESSION_LOCK, "a+")  # noqa: SIM115 - held for the session
    try:
        fcntl.flock(fh, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        fh.close()
        pytest.exit("another backend pytest session is already running (tests/ and e1_tests/ share one preview "
                    "backend and database). Run them once, together: cd /app/backend && python -m pytest -q "
                    "-p no:cacheprovider  (see TESTING.md)", returncode=4)
    os.environ[OWNER] = str(os.getpid())  # inherited by the xdist workers and any nested run
    _session["fh"] = fh
    from tests.harness import account_guard  # T21 P0 (D-99): the session-end account guard
    _session["ledger"] = Path(tempfile.gettempdir()) / f"tribe_account_ledger_{os.getpid()}"
    account_guard.start(_session["ledger"])  # snapshot + ledger env, inherited by the workers


def pytest_collection_modifyitems(config, items):
    """T18-R2 (D-67): `perf` tests run only when the mark expression asks for them (`-m perf`)."""
    if "perf" in (config.getoption("markexpr") or ""):
        return
    keep, drop = [], []
    for it in items:
        (drop if it.get_closest_marker("perf") else keep).append(it)
    if drop:
        config.hook.pytest_deselected(items=drop)
        items[:] = keep


def pytest_unconfigure(config):
    led = _session.pop("ledger", None)
    if led is not None:  # T21 P0 (D-99): sweep what this session created and left; one audited count
        import json  # noqa: PLC0415

        from tests.harness import account_guard  # noqa: PLC0415
        out = account_guard.finish(led)
        (Path(tempfile.gettempdir()) / "tribe_last_session_sweep.json").write_text(json.dumps(out) + "\n")
        print(f"\naccount guard (D-99): {json.dumps(out)}")
    fh = _session.pop("fh", None)
    if fh is not None:
        fh.close()
        os.environ.pop(OWNER, None)


@pytest.fixture(autouse=True)
def _quiet_db_lock(request):
    if request.node.get_closest_marker("quiet_db_subprocess"):  # its child takes the exclusive lock itself
        yield
    elif request.node.get_closest_marker("preview_quiet") or request.node.get_closest_marker("load_isolated"):
        with shared_writes(), quiet_db():  # exclusive: converted in place, so later quiet_db() calls nest safely
            yield
    else:
        with shared_writes():
            yield


@pytest.fixture(autouse=True)
def _optional_subscriptions_reset():
    """T18-R2: the relay's optional subscriptions (`relay.OPTIONAL_ON`, set by an in-process worker while the
    projection flag is on) are process-global; no test inherits another test's. Moving the perf tests out of the
    default suite changed which tests share an xdist worker and exposed this leak."""
    from modules.platform_events import relay  # noqa: PLC0415
    relay.OPTIONAL_ON.clear()
    yield
    relay.OPTIONAL_ON.clear()


# T15-R2: an optional trace of module boundaries, so a resource sampler outside pytest (mongod's open files and
# connections) can be read per test module. Off unless TRIBE_MODULE_TRACE names a file; one line per module start.
_TRACE = os.environ.get("TRIBE_MODULE_TRACE")
_last_module: dict = {}


def pytest_runtest_logstart(nodeid, location):
    if not _TRACE:
        return
    mod = nodeid.split("::", 1)[0]
    if _last_module.get("m") != mod:
        _last_module["m"] = mod
        import time  # noqa: PLC0415
        with open(_TRACE, "a") as f:
            f.write(f"{time.time():.3f} {os.environ.get('PYTEST_XDIST_WORKER', 'main')} {mod}\n")
