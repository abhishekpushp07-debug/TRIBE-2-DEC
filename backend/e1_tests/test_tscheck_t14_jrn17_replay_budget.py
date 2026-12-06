"""T14 JRN-17 / Q-5 + Q-8: replay budget isolation. A large replay apply (own process, fake provider, harness DB)
runs while we measure
  (a) sign-in over HTTP on the live preview server :8001 (POST /api/v1/auth/email/verify, a neutral 400 path),
  (b) the email-request + verify code path in-process on the harness DB with a fake code sender (the real
      /email/request would spend the shared 20/hour provider quota, so it is not hit over HTTP),
200 calls before vs 200 during; p95 change must be <= +20 ms. Then 200 live lock events are written during the replay
and consumed by the live consumer; p95 lag must be < 5 s. Size: REPLAY_N rows (reduced from 10,000)."""
import pytest
import asyncio
import signal
import subprocess
import time
import uuid

import httpx

import t14b
from t13 import CWD, PY, run_harness

REPLAY_N, CALLS, LIVE = 5000, 200, 200
API = "http://localhost:8001/api/v1"
H = {"x-tribe-app-version": "1.0.0", "content-type": "application/json"}


def http_sign_in(n):
    ms = []
    with httpx.Client(timeout=10, headers=H) as c:
        for i in range(n):
            t = time.perf_counter()
            r = c.post(f"{API}/auth/email/verify", json={"email": f"tscheck-t14b-q5-{uuid.uuid4().hex[:8]}@example.com",
                                                          "code": "000000"})
            ms.append((time.perf_counter() - t) * 1000)
            assert r.status_code == 400, r.text[:200]
    return ms


def harness_code_path(dbn, n, tag):
    from modules.identity import email_otp
    box = []

    async def sink(to, subject, html):
        import re
        box.append(re.search(r"\b(\d{6})\b", html).group(1))

    async def go(d):
        orig = email_otp.SENDER["send"]
        email_otp.SENDER["send"] = sink
        ms = []
        try:
            for i in range(n // 2):
                e = f"tscheck-t14b-{tag}-{i}-{uuid.uuid4().hex[:6]}@example.com"
                t = time.perf_counter()
                await email_otp.request_code(d, e, f"10.77.{i // 250}.{i % 250 + 1}")
                ms.append((time.perf_counter() - t) * 1000)
                t = time.perf_counter()
                await email_otp.verify_code(d, e, box[-1])
                ms.append((time.perf_counter() - t) * 1000)
        finally:
            email_otp.SENDER["send"] = orig
        return ms
    return run_harness(dbn, go)


def live_lag(dbn, accs):
    from modules.identity import security
    from modules.platform_events import consumer, relay

    async def go(d):
        orig, budget = consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR

        async def fake(*a):
            return None
        consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = fake, 10**9
        try:
            await asyncio.gather(*(security.lock(d, a, "compromised", "tscheck-sdet") for a in accs))
            fence = await relay.acquire(d, "tscheck-relay", 10)
            t0 = time.monotonic()
            while time.monotonic() - t0 < 60:
                await relay.relay_once(d, fence)
                await consumer.consume_once(d, "tscheck-live", limit=1000)
                if await d.events_receipts.count_documents({"entity_id": {"$in": accs}, "status": "applied"}) >= len(accs):
                    break
        finally:
            consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = orig, budget
        at = {o["_id"]: o["at"] async for o in d.events_outbox.find({"entity_id": {"$in": accs}}, {"at": 1})}
        return sorted([(r["sent_at"] - at[r["event_id"]]).total_seconds() async for r in
                       d.events_receipts.find({"entity_id": {"$in": accs}, "status": "applied"})])
    return run_harness(dbn, go)


@pytest.mark.load_isolated  # T15-R2: a timing measurement runs alone
def test_replay_does_not_slow_sign_in_or_live_delivery(tmp_path):
    dbn = t14b.harness_name()
    sink = str(tmp_path / "sends.jsonl")
    proc = None
    try:
        d = t14b.mdb(dbn)
        old = t14b.make_accounts(d, REPLAY_N)
        t14b.missed_rows(d, old)
        live = t14b.make_accounts(d, LIVE)
        run, ins = t14b.dry_and_inspect(dbn, sink)
        assert ins["counts"]["would_apply"] == REPLAY_N
        http_sign_in(20), harness_code_path(dbn, 20, "warm")  # warm-up, not measured
        before_http, before_code = http_sign_in(CALLS), harness_code_path(dbn, CALLS, "before")
        proc = subprocess.Popen([PY, "-m", "modules.platform_events.ops", "replay", "--apply", run,
                                 *t14b.base(dbn, sink)], cwd=CWD, stdout=subprocess.DEVNULL,
                                stderr=subprocess.DEVNULL)
        assert t14b.wait(lambda: d.events_replay_runs.find_one({"_id": run})["checkpoint"] >= 100, 60)
        ck0 = d.events_replay_runs.find_one({"_id": run})["checkpoint"]
        during_http, during_code = http_sign_in(CALLS), harness_code_path(dbn, CALLS, "during")
        ck1 = d.events_replay_runs.find_one({"_id": run})["checkpoint"]
        lags = live_lag(dbn, live)
        ck2 = d.events_replay_runs.find_one({"_id": run})["checkpoint"]
        still = proc.poll() is None
    finally:
        if proc and proc.poll() is None:
            proc.send_signal(signal.SIGTERM)
            proc.wait(timeout=30)
    try:
        s = {"replay_rows": REPLAY_N, "calls_each": CALLS, "live_events": LIVE,
             "http_verify_p95_ms": [round(t14b.p95(before_http), 2), round(t14b.p95(during_http), 2)],
             "code_path_p95_ms": [round(t14b.p95(before_code), 2), round(t14b.p95(during_code), 2)],
             "replay_checkpoint": [ck0, ck1, ck2], "replay_running_throughout": still,
             "live_applied": len(lags), "live_p95_lag_s": lags and round(t14b.p95(lags), 3),
             "fake_sends": len(t14b.sink_lines(sink))}
        print("JRN-17", s)
        assert still and ck1 > ck0, s  # the replay was really applying while we measured
        assert t14b.p95(during_http) - t14b.p95(before_http) <= 20, s
        assert t14b.p95(during_code) - t14b.p95(before_code) <= 20, s
        assert len(lags) == LIVE and t14b.p95(lags) < 5, s
    finally:
        t14b.drop(dbn)
