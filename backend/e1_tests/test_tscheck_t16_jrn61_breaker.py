"""JRN-61: storage loss (timeout fault) opens the breaker; fail-fast 503 storage_unavailable + Retry-After with no
provider call; revoke still works; ops breaker refuses '@' and is audited. Fake store, accelerated breaker clock."""
import subprocess
import sys
import time

import pytest
from t16b import _close_clients, ident, rd, stor, bulk, run, signed_in, reserve, jpeg, grant, fetch, uploaded, KB  # noqa: F401
from modules.platform_storage import breaker
from tests.test_t16_p2_reads import A

K = 20.0


@pytest.fixture()
def brk(rd, monkeypatch):
    base = time.monotonic()
    monkeypatch.setattr(breaker, "clock", lambda: base + (time.monotonic() - base) * K)
    monkeypatch.setattr(breaker, "CALL_TIMEOUT_S", 0.3)
    breaker.BREAKER.reset()
    yield rd
    breaker.BREAKER.reset()


def test_timeouts_trip_then_fail_fast(brk, monkeypatch):
    db, sink, fake = brk
    monkeypatch.setattr(breaker, "clock", time.monotonic)  # real time: timeouts must land in one 10 s window
    monkeypatch.setattr(breaker, "CALL_TIMEOUT_S", 0.2)

    async def go(c):
        auth = await signed_in(c, sink, "tscheck-t16c-j61@example.com")
        aid, _ = await uploaded(c, auth, jpeg(4 * KB))
        fake.mode = "timeout"
        n = 0
        while breaker.BREAKER.state == "closed" and n < 30:
            g = (await grant(c, auth, aid)).json().get("read_grant", "x")
            await fetch(c, auth, aid, g)
            n += 1
        calls = len(fake.calls)
        fast = [await grant(c, auth, aid), await reserve(c, auth, size=100)]
        no_calls = len(fake.calls) == calls
        rv = (await c.post(f"{A}/{aid}/revoke", headers=auth)).status_code
        fake.mode = None
        return n, fast, no_calls, rv

    n, fast, no_calls, rv = run(go)
    assert breaker.BREAKER.state != "closed" or n < 30
    for r in fast:
        assert r.status_code == 503 and r.json()["code"] == "storage_unavailable"
        assert int(r.headers["retry-after"]) >= 1
    assert no_calls and rv == 200


def test_ops_breaker_refuses_at_and_audits(brk):
    db, _, _ = brk

    def cli(*a):
        return subprocess.run([sys.executable, "-m", "modules.platform_storage.ops", "breaker", *a, "--db", db.name],
                              cwd="/app/backend", capture_output=True, text=True, timeout=60)
    assert cli("--open", "--operator", "x@y.z", "--reason", "tscheck").returncode != 0
    assert cli("--open", "--operator", "tscheck", "--reason", "tscheck_drill").returncode == 0
    assert cli("--auto", "--operator", "tscheck", "--reason", "tscheck_drill").returncode == 0
    modes = [a["mode"] for a in db.storage_audit.find({"kind": "breaker_forced"}).sort("at", 1)]
    assert modes == ["open", "auto"]
