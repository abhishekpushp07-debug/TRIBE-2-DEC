"""T13 JRN-8: ops CLI status / pause / resume. status shows flag, pause state, slot holder/fence/expiry/heartbeat,
pending counts and lag, with no email; pause/resume need --operator and --reason and are audited; pause stops at
a safe point and resume continues; platform.events_workers is off for production; an idle or paused worker makes 0
database writes. Harness DBs (--db) only; the shared preview workers are never paused here."""
import asyncio
import json
import os
import re
import subprocess
import time
import uuid
from datetime import datetime, timezone

import t13
from modules.identity import accounts, security
from modules.platform_events import consumer, ops, relay, worker
from shared_mongo import client as shared_client  # noqa: E402  T15-R2: no client per call


def cli(*args):
    return subprocess.run([t13.PY, "-m", "modules.platform_events.ops", *args], cwd=t13.CWD, capture_output=True,
                          text=True, timeout=60)


def seed(d, n):
    async def go():
        for _ in range(n):
            email = f"delivered+tscheck-t13-jrn8-{uuid.uuid4().hex[:8]}@resend.dev"
            acc, _ = await accounts.resolve_or_create(d, "email_otp", email, email, True)
            await security.lock(d, acc.id, "compromised", "tscheck-sdet")
    return go()


def test_status_pause_resume_safe_point_prod_off_and_zero_writes():
    dbn = t13.harness_name()
    sends = []

    async def fake(to, subject, html):
        sends.append(consumer.SENDING.get())
    orig, budget = consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR
    consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = fake, 10**9
    m = shared_client(True)[dbn]
    try:
        async def prep(d):
            await seed(d, 3)
            f = await relay.acquire(d, "tscheck-relay", 5)
            await relay.relay_once(d, f)
            return f
        t13.run_harness(dbn, prep)

        # status
        r = cli("status", "--db", dbn)
        assert r.returncode == 0, r.stderr[-300:]
        st = json.loads(r.stdout)
        assert "@" not in r.stdout, "email address in status output"
        assert st["environment"] == "preview" and st["workers_flag_on"] is True
        assert set(st["paused"]) == {"relay", "security_notice", "replay", "security_state", "storage_sweeper", "erasure", "safety_triage", "safety_actions", "safety_deadlines", "revocation_fanout"}  # T14: + replay; T15 P5; T18 P3b-1
        assert {s["slot"] for s in st["leases"]} == {"relay", "security_notice:0", "security_notice:1", "replay",
                                                  "security_state", "storage_sweeper", "erasure", "safety_triage", "safety_actions", "safety_deadlines", "revocation_fanout"}  # T14: + replay; T15 P5; T16 P3; T18 P3b-1
        rl = next(s for s in st["leases"] if s["slot"] == "relay")
        assert {"holder", "fence", "live", "expires_in_s", "heartbeat_age_s"} <= set(rl) and rl["holder"] == "tscheck-relay"
        assert st["pending"]["outbox_open"]["security_notice"] == 3
        assert {"entities", "events", "receipts_in_progress", "staged_outputs"} <= set(st["pending"])
        assert {"oldest_pending_event", "oldest_open_outbox_row", "commit_to_send_p50", "commit_to_send_p95"} <= set(st["lag_s"])

        # pause/resume need --operator and --reason (missing or blank -> refused) and are audited
        assert cli("pause", "--kind", "security_notice", "--db", dbn, "--reason", "x").returncode != 0
        assert cli("pause", "--kind", "security_notice", "--db", dbn, "--operator", "tscheck-sdet").returncode != 0
        bl = cli("pause", "--kind", "security_notice", "--db", dbn, "--operator", " ", "--reason", "x")
        assert bl.returncode != 0 and m.events_control.count_documents({}) == 0, bl.stdout
        ok = cli("pause", "--kind", "all", "--db", dbn, "--operator", "tscheck-sdet", "--reason", "tscheck jrn8")
        assert ok.returncode == 0 and json.loads(cli("status", "--db", dbn).stdout)["paused"] == \
            {"relay": True, "security_notice": True, "replay": True, "security_state": True, "storage_sweeper": True, "erasure": True, "safety_triage": True, "safety_actions": True, "safety_deadlines": True, "revocation_fanout": True}
        assert cli("resume", "--kind", "all", "--db", dbn, "--operator", "tscheck-sdet",
                   "--reason", "tscheck jrn8 done").returncode == 0
        aud = m.events_control.find_one({"_id": "security_notice"})
        assert [(a["paused"], a["by"], a["reason"]) for a in aud["audit"]] == \
            [(True, "tscheck-sdet", "tscheck jrn8"), (False, "tscheck-sdet", "tscheck jrn8 done")]

        # pause mid-pass stops at a safe point (after one published receipt); resume continues
        async def safe_point(d):
            lease = await consumer.leases.grant(d, consumer.KIND, "tscheck-w", 30)
            g = worker._Guard(d, consumer.KIND, lease)

            async def stop():
                g.read = -1e9  # read the pause at every safe point
                return await g()

            def pause_now():
                ops.set_paused(m.client[dbn], ["security_notice"], True, "tscheck-sdet", "tscheck mid-pass")
            s1 = await consumer.consume_once(d, lease, stop=stop, hooks={"applied": pause_now})
            mid = {r["status"]: 0 for r in []}
            async for r in d.events_receipts.find({}, {"status": 1}):
                mid[r["status"]] = mid.get(r["status"], 0) + 1
            ops.set_paused(m.client[dbn], ["security_notice"], False, "tscheck-sdet", "tscheck mid-pass done")
            g.lease = lease
            s2 = await consumer.consume_once(d, lease, stop=stop)
            await consumer.leases.release(d, lease)
            return s1, mid, s2
        s1, mid, s2 = t13.run_harness(dbn, safe_point)
        print("paused pass", s1, "receipts at pause", mid, "| resumed pass", s2)
        assert s1.get("applied") == 1 and s1.get("stopped") == 1 and mid == {"applied": 1}, (s1, mid)
        assert s2.get("applied") == 2 and m.events_outbox.count_documents({"todo": "security_notice"}) == 0
        assert len(sends) == 3 and len(set(sends)) == 3

        # production: the registry default is off and no rule turns it on for production
        from modules.platform_flags import store
        from modules.platform_flags.evaluate import Context, evaluate
        from modules.platform_flags.registry import BY_KEY, MIN_APP_VERSION

        async def flag():
            snap = await store.snapshot()
            now = datetime.now(timezone.utc)
            return [evaluate(worker.KEY, Context(environment=e, campus=None, app_version=MIN_APP_VERSION,
                                                 account=None), snap, now) for e in ("production", "preview")]
        prod, prev = t13.run_harness(dbn, lambda d: flag())
        assert BY_KEY[worker.KEY].default is False and prod is False and prev is True

        # 0 writes: the real worker loop on this harness DB, first idle (nothing pending), then paused with work
        def run_worker(seconds):
            env = {**os.environ, "IDENTITY_DB_NAME": dbn}
            code = ("import asyncio,sys;sys.path.insert(0,'/app/backend');from modules.platform_events import worker,consumer\n"
                    "async def _fake(*a): pass\n"
                    "consumer.PROVIDER['send']=_fake; consumer.PREVIEW_SENDS_PER_HOUR=10**9\n"
                    f"try:\n asyncio.run(asyncio.wait_for(worker.run_forever(),{seconds}))\n"
                    "except asyncio.TimeoutError: print('ran')")
            return subprocess.run([t13.PY, "-c", code], cwd=t13.CWD, env=env, capture_output=True, text=True,
                                  timeout=60)
        time.sleep(1)
        before = t13.ns_writes(dbn)
        w = run_worker(4)
        idle = {k: v - before.get(k, 0) for k, v in t13.ns_writes(dbn).items() if v != before.get(k, 0)}
        assert "ran" in w.stdout, w.stderr[-300:]
        t13.run_harness(dbn, lambda d: seed(d, 1))  # new pending work
        ops.set_paused(m.client[dbn], ["relay", "security_notice"], True, "tscheck-sdet", "tscheck zero writes")
        before = t13.ns_writes(dbn)
        w = run_worker(4)
        paused = {k: v - before.get(k, 0) for k, v in t13.ns_writes(dbn).items() if v != before.get(k, 0)}
        print("idle writes", idle, "| paused writes", paused)
        assert idle == {} and paused == {}, (idle, paused)
        assert m.identity_accounts.count_documents(relay.PENDING) == 1
        ops.set_paused(m.client[dbn], ["relay", "security_notice"], False, "tscheck-sdet", "tscheck zero done")
        w = run_worker(5)  # resume continues from what is pending
        assert m.identity_accounts.count_documents(relay.PENDING) == 0 and len(
            [1 for r in m.events_receipts.find({"consumer": "security_notice", "status": "applied"})]) == 4, w.stderr[-300:]
        # T15 P5: with platform.contracts_projection on in preview, the worker also feeds security_state receipts
    finally:
        consumer.PROVIDER["send"], consumer.PREVIEW_SENDS_PER_HOUR = orig, budget
        t13.drop(dbn)
