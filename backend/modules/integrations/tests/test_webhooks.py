"""Tribe 7 P2 (REQ-4..6, JRN-2, JRN-3, Q-2): verified, deduplicated, never-backwards webhooks."""
import asyncio
import json
import os
import random
import time

import httpx
from fastapi import FastAPI

from modules.integrations.routes import router
from modules.integrations.webhooks import sign
from tests.worker_db import install_small_app_clients  # noqa: E402  REQ-30

URL = "/api/v1/integrations/webhooks/test.webhook"


def app():
    a = FastAPI()
    a.include_router(router)
    return a


def signed(secret, ev, ts=None):
    body = json.dumps(ev).encode()
    ts = str(int(time.time()) if ts is None else ts)
    return body, {"x-tribe-timestamp": ts, "x-tribe-signature": sign(secret.encode(), ts, body),
                  "content-type": "application/json"}


async def post_all(deliveries, concurrency=25):
    from modules.integrations import state
    from modules.platform_flags import store
    state.reset()
    install_small_app_clients()  # motor clients are bound to one event loop; each asyncio.run is a new one
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app()), base_url="http://t") as c:
        sem = asyncio.Semaphore(concurrency)

        async def one(body, headers, path=URL):
            async with sem:
                r = await c.post(path, content=body, headers=headers)
                return r.status_code, (r.json() if r.headers.get("content-type", "").startswith("application/") else None)
        return await asyncio.gather(*(one(*d) for d in deliveries))


def ev(eid, rid="R1", st="active", seq=1):
    return {"event_id": eid, "record_id": rid, "state": st, "seq": seq}


def test_applied_once_duplicate_ignored_older_never_backwards(integ):
    db, secret = integ
    out = asyncio.run(post_all([signed(secret, ev("e2", st="closed", seq=2))]))
    out += asyncio.run(post_all([signed(secret, ev("e2", st="closed", seq=2)), signed(secret, ev("e1", st="open", seq=1))]))
    assert [o[1]["result"] for o in out] == ["applied", "ignored", "ignored"]
    rec = db.integ_records.find_one({"_id": "test.webhook:R1"})
    assert rec["state"] == "closed" and rec["seq"] == 2
    assert [p["event_id"] for p in rec["pending_events"]] == ["e2"]
    assert rec["pending_events"][0]["type"] == "test.webhook.state_changed"


def test_refusals_change_nothing(integ):
    db, secret = integ
    body, h = signed(secret, ev("x1"))
    bad_sig = {**h, "x-tribe-signature": "v1=" + "0" * 64}
    old_body, old_h = signed(secret, ev("x2"), ts=int(time.time()) - 600)
    other_secret = signed("another-secret-not-configured", ev("x3"))
    res = asyncio.run(post_all([(body, bad_sig), (old_body, old_h), other_secret, (body, {}),
                                (body, h, "/api/v1/integrations/webhooks/unknown.vendor"),
                                (b"not json", signed(secret, ev("x4"))[1])]))
    assert [r[0] for r in res[:5]] == [401, 401, 401, 401, 404]
    assert res[5][0] == 401  # a signature over a different body
    assert db.integ_records.count_documents({}) == 0


def test_kill_switch_off_means_404_and_no_change(integ):
    db, secret = integ
    from modules.platform_flags import cli as flags_cli
    from modules.platform_flags import store
    flags_cli.set_rule(db, "integrations.test_webhook", "environment", "preview", False, "tests", "off")
    store.reset_cache()
    res = asyncio.run(post_all([signed(secret, ev("k1"))]))
    assert res[0][0] == 404 and db.integ_records.count_documents({}) == 0


def test_q2_500_replayed_duplicated_reordered(integ):
    db, secret = integ
    rnd = random.Random(7)
    unique = [ev(f"r{r}-e{s}", rid=f"r{r}", st=f"s{s}", seq=s) for r in range(50) for s in range(1, 7)]  # 300
    deliveries = unique + [rnd.choice(unique) for _ in range(200)]                                       # +200 replays
    rnd.shuffle(deliveries)
    res = asyncio.run(post_all([signed(secret, e) for e in deliveries]))
    assert len(res) == 500 and all(code == 200 for code, _ in res)
    doubles = backwards = wrong_final = 0
    for rec in db.integ_records.find():
        ids = [p["event_id"] for p in rec["pending_events"]]
        doubles += len(ids) - len(set(ids))
        seqs = [p["seq"] for p in rec["pending_events"]]
        backwards += sum(1 for a, b in zip(seqs, seqs[1:]) if b <= a)
        wrong_final += rec["seq"] != 6 or rec["state"] != "s6"
    applied = sum(1 for _, b in res if b["result"] == "applied")
    summary = {"deliveries": 500, "unique_events": 300, "records": db.integ_records.count_documents({}),
               "applied": applied, "double_applied": doubles, "backwards": backwards, "wrong_final_state": wrong_final}
    if os.environ.get("INTEG_EVIDENCE_DIR"):
        with open(os.path.join(os.environ["INTEG_EVIDENCE_DIR"], "q2-webhooks.json"), "w") as f:
            json.dump(summary, f, indent=1)
    assert summary["records"] == 50 and doubles == 0 and backwards == 0 and wrong_final == 0
