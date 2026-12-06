"""Tribe 15 P5 · CS-221: stale read-model invalidation, newest privacy wins (REQ-49..REQ-51; JRN-43, JRN-44).

Q-6 (200 out-of-order deliveries, then a rebuild: 0 broadened), kill -9 between effect and receipt (0 divergence),
Q-9 and Q-3 with the second consumer running, and an idle consumer making 0 writes.
"""
import pytest
import asyncio
import json
import os
import random
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]

from modules.identity import security  # noqa: E402
from modules.identity.tests.support import ident  # noqa: E402,F401
from modules.platform_contracts import gate, lineage, projection  # noqa: E402
from modules.platform_contracts.projection import Proj  # noqa: E402
from modules.platform_events import leases, producer, relay, restrictions, security_state  # noqa: E402
from tests import test_t14_p2_dlq as t14, test_t15_p1_contracts as t15p1  # noqa: E402
from tests.test_t13_p2_consumer import Fake, arun, make, move_and_consume  # noqa: E402

P = projection.SECURITY_STATE
LOCK, UNLOCK, ADD, REMOVE = ("identity.account_locked", "identity.account_unlocked", "identity.method_added",
                             "identity.method_removed")
NOW = lambda: datetime.now(timezone.utc)  # noqa: E731


def ops(*args, db=None):
    return subprocess.run([sys.executable, "-m", "modules.platform_events.ops", *args,
                           *(["--db", db] if db else [])], cwd=BACKEND, capture_output=True, text=True, timeout=120)


def project(d, holder="p5"):
    return security_state.consume_once(d, holder, limit=5000)


def rebuild(dry_run, op="tests", reason="p5 check"):
    return lambda d: projection.rebuild(d, "security_state", op, reason, dry_run=dry_run, wait_s=5)


# ---- REQ-49, REQ-50, JRN-43: the helper; newer only, idempotent, restriction wins and is sticky


def test_jrn43_apply_is_newer_only_idempotent_and_restriction_always_wins(ident):
    db, _, _ = ident
    [a] = make(db, 1)
    t = NOW() - timedelta(minutes=10)

    async def go(d):
        p = Proj.of(d)
        out = [await projection.apply(p, a, 2, {"at": t, "locked": True}, "ids_only", family="security"),
               await projection.apply(p, a, 1, {"at": t - timedelta(minutes=1), "locked": False}, "ids_only",
                                      family="security"),
               await projection.apply(p, a, 2, {"at": t, "locked": True}, "ids_only", family="security")]
        before = await d[P].find_one({"_id": a})
        out += [await projection.apply(p, a, 3, {"at": t + timedelta(minutes=1)}, "restricted", family="security"),
                await projection.apply(p, a, 2, {"at": t, "locked": False}, "ids_only", family="security"),
                await projection.apply(p, a, 9, {"at": t + timedelta(minutes=2), "locked": False}, "ids_only",
                                       family="security")]
        return out, before, await d[P].find_one({"_id": a})
    out, before, row = arun(go)
    assert out == ["applied", "stale", "stale", "restricted", "kept_restricted", "kept_restricted"]
    assert before["rev"] == {"security": 2} and before["locked"] is True and before["restricted"] is False
    assert row["restricted"] is True and row["audience"] == "restricted" and row["locked"] is None
    assert row["rev"] == {"security": 9}  # the rev moves up; the values never come back
    # the watermark: an update it covers is refused and the row restricted
    [b] = make(db, 1)
    restrictions.restrict(db, b, "privacy_request", "tests")
    assert db[P].find_one({"_id": b})["restricted"] is True  # at once, before any event (on_restricted)
    got = arun(lambda d: projection.apply(Proj.of(d), b, 1, {"at": NOW() - timedelta(seconds=5), "locked": True},
                                          "ids_only", family="security"))
    assert got == "restricted" and db[P].find_one({"_id": b})["locked"] is None


# ---- Q-6: 200 out-of-order deliveries, broad updates after newer restrictions, then a rebuild; 0 broadened


def _rows(db, accs, rng):
    """10 events per account over both rev families; some restricted by class (v0, no scope), some by watermark."""
    base, rows = NOW() - timedelta(hours=1), []
    for i, a in enumerate(accs):
        for k in range(10):
            fam_lock = k % 2 == 0
            rev = k // 2 + 1
            row = {"_id": producer.event_id(), "type": (LOCK if rev % 2 else UNLOCK) if fam_lock else (
                ADD if rev % 2 else REMOVE), "entity_id": a, "rev": rev, "at": base + timedelta(seconds=i * 60 + k),
                "source": "identity_accounts", "moved_at": NOW(), "fence": 1, "todo": ["security_state"]}
            if i % 5 == 1 and k == 8:  # a newer restricted state (an old event: no scope, no class)
                row.update(v=0, seq=row.pop("rev"), origin="support note")
            rows.append(row)
    db.events_outbox.insert_many(rows)
    for a in accs[3::5]:  # restricted by watermark, half-way through their events
        restrictions.restrict(db, a, "privacy_request", "tests", at=base + timedelta(seconds=accs.index(a) * 60 + 4))
    rng.shuffle(rows)
    for a in accs[1::5]:  # broad, older updates delivered AFTER the newer restricted one
        mine = [r for r in rows if r["entity_id"] == a]
        newest = next(r for r in mine if r.get("v") == 0)
        rows = [r for r in rows if r["entity_id"] != a] + [newest] + [r for r in mine if r is not newest]
    return rows


def _expected(db, accs):
    out = {}
    marks = {r["_id"]: r["watermark"] for r in db.events_restrictions.find({"_id": {"$in": accs}})}
    for a in accs:
        evs = list(db.events_outbox.find({"entity_id": a}))
        revs, last = {}, max(e["at"] for e in evs)
        for e in evs:
            fam = projection.FAMILY[e["type"]]
            revs[fam] = max(revs.get(fam, 0), e.get("rev", e.get("seq")))
        restricted = a in marks or any(e.get("v") == 0 for e in evs)
        if restricted:
            out[a] = {"restricted": True, "locked": None, "method_count": None, "rev": revs}
        else:
            top = max((e for e in evs if projection.FAMILY[e["type"]] == "security"), key=lambda e: e["rev"])
            out[a] = {"restricted": False, "locked": top["type"] == LOCK, "method_count": 0, "rev": revs}
        out[a]["last_event_at"] = last
    return out


def _check(db, expected):
    bad, broadened = [], 0
    for a, want in expected.items():
        row = db[P].find_one({"_id": a})
        got = {k: row.get(k) for k in want}
        got["last_event_at"] = row["last_event_at"].replace(tzinfo=None) if row.get("last_event_at") else None
        want = {**want, "last_event_at": want["last_event_at"].replace(tzinfo=None)}
        if got != want:
            bad.append(a)
        if want["restricted"] and not row["restricted"]:
            broadened += 1
    return bad, broadened


def test_q6_jrn44_200_out_of_order_deliveries_then_a_rebuild_zero_broadened(ident):
    db, _, _ = ident
    rng = random.Random(15)
    accs = make(db, 20)
    rows = _rows(db, accs, rng)
    lease = arun(lambda d: leases.grant(d, "security_state", "q6", 60))

    async def deliver(d):
        out = {}
        for r in rows:
            got = await security_state.handle(d, r, lease)
            out[got] = out.get(got, 0) + 1
        await leases.release(d, lease)
        return out
    outcomes = arun(deliver)
    assert outcomes == {"applied": 200}
    reasons = {}
    for r in db.events_receipts.find({"consumer": "security_state"}):
        reasons[r["reason"]] = reasons.get(r["reason"], 0) + 1
    expected = _expected(db, accs)
    bad, broadened = _check(db, expected)
    assert bad == [] and broadened == 0
    dry = arun(rebuild(True))
    assert dry["diff"]["equal"] and not dry["swapped"] and dry["events"] == 200
    done = arun(rebuild(False))
    assert done["swapped"] and done["diff"]["equal"]
    bad2, broadened2 = _check(db, expected)
    assert bad2 == [] and broadened2 == 0 and db.list_collection_names().count(P + "__shadow") == 0
    n_restricted = sum(v["restricted"] for v in expected.values())
    print("Q-6", {"deliveries": len(rows), "entities": len(accs), "restricted_entities": n_restricted,
                  "outcomes": reasons, "broadened": broadened + broadened2, "mismatches": len(bad) + len(bad2),
                  "rebuild_equal": dry["diff"]["equal"], "rebuild_s": done["duration_s"]})


# ---- JRN-44 by the command line: dry run, swap, refusals, audit


def test_jrn44_ops_projection_rebuild_cli_dry_run_swap_audit_and_refusals(ident, monkeypatch):
    db, _, _ = ident
    Fake(monkeypatch)
    monkeypatch.setattr(relay, "OPTIONAL_ON", {"security_state"})
    a, b, c = make(db, 3)
    for x in (a, b, c):
        arun(lambda d, x=x: security.lock(d, x, "compromised", "tests"))
    arun(lambda d: security.unlock(d, b, 1, "tests"))
    arun(move_and_consume)
    arun(project)
    restrictions.restrict(db, c, "privacy_request", "tests")
    live = {r["_id"]: r for r in db[P].find({})}
    assert (live[a]["locked"], live[b]["locked"], live[c]["restricted"]) == (True, False, True)
    dry = ops("projection", "rebuild", "--name", "security_state", "--operator", "tests", "--reason", "p5 dry",
              "--dry-run", db=db.name)
    out = json.loads(dry.stdout)["rebuild"]
    assert dry.returncode == 0 and out["diff"]["equal"] and out["swapped"] is False
    db[P].update_one({"_id": b}, {"$set": {"locked": True}})  # a drifted live row
    d2 = json.loads(ops("projection", "rebuild", "--name", "security_state", "--operator", "tests", "--reason",
                        "p5 dry", "--dry-run", db=db.name).stdout)["rebuild"]
    assert d2["diff"]["different"] == 1 and d2["diff"]["entities"] == [b] and db[P].find_one({"_id": b})["locked"]
    sw = json.loads(ops("projection", "rebuild", "--name", "security_state", "--operator", "tests", "--reason",
                        "p5 swap", db=db.name).stdout)["rebuild"]
    assert sw["swapped"] and db[P].find_one({"_id": b})["locked"] is False and db[P].find_one({"_id": c})["restricted"]
    assert ops("projection", "rebuild", "--name", "security_state", "--operator", "x@y.z", "--reason", "r",
               db=db.name).returncode != 0
    assert ops("projection", "rebuild", "--name", "security_state", "--operator", "t", "--reason", "a@b.c",
               db=db.name).returncode != 0
    assert ops("projection", "rebuild", "--name", "nope", "--operator", "t", "--reason", "r",
               db=db.name).returncode != 0
    audit = list(db[projection.AUDIT].find({}))
    assert len(audit) == 3 and all(x["operator"] == "tests" for x in audit)
    assert "@" not in json.dumps(audit, default=str)


# ---- the real flow: the relay subscribes the consumer only while the flag is on


def test_flag_gates_the_subscription_and_live_flow_keeps_restricted(ident, monkeypatch):
    db, _, _ = ident
    Fake(monkeypatch)
    [off] = make(db, 1)
    arun(lambda d: security.lock(d, off, "compromised", "tests"))
    arun(move_and_consume)
    assert db.events_outbox.find_one({"entity_id": off}).get("todo") is None  # flag off: not subscribed
    monkeypatch.setattr(relay, "OPTIONAL_ON", {"security_state"})
    [a] = make(db, 1)
    arun(lambda d: security.lock(d, a, "compromised", "tests"))
    arun(lambda d: relay_only(d))
    assert db.events_outbox.find_one({"entity_id": a})["todo"] == ["security_notice", "security_state"]
    arun(project)
    assert db[P].find_one({"_id": a})["locked"] is True
    restrictions.restrict(db, a, "privacy_request", "tests")
    arun(lambda d: security.unlock(d, a, 1, "tests"))  # newer than the watermark, broad: never widens
    arun(move_and_consume)
    arun(project)
    row = db[P].find_one({"_id": a})
    assert row["restricted"] is True and row["locked"] is None and row["rev"]["security"] == 2
    r = db.events_receipts.find_one({"consumer": "security_state", "rev": 2})
    assert (r["status"], r["reason"]) == ("applied", "kept_restricted")
    assert gate.findings() == []
    lin = lineage.report("identity.account_locked")
    assert lin["event_types"]["identity.account_locked"]["consumers"]["security_state"] == {
        "module": "platform_events", "accepts": [1]}


async def relay_only(d):
    fence = await relay.acquire(d, "p5", 5)
    await relay.relay_once(d, fence, limit=1000)
    await relay.release(d, "p5", fence)


# ---- kill -9 between the effect and the receipt, then resume: 0 divergence


def test_kill9_between_effect_and_receipt_resumes_with_zero_divergence(ident):
    db, _, _ = ident
    accs = make(db, 60)
    _rows(db, accs, random.Random(3))
    kills = 0
    for _ in range(3):
        p = subprocess.run([sys.executable, "-m", "modules.platform_events.security_state", "--db", db.name,
                            "--crash-at", "effect", "--crash-after", "40", "--ttl", "1.5"], cwd=BACKEND,
                           capture_output=True, text=True, timeout=120, env=dict(os.environ))
        kills += p.returncode == -9
        time.sleep(1.8)  # the killed pass's lease runs out
    arun(project)
    left = db.events_outbox.count_documents({"todo": "security_state"})
    receipts = list(db.events_receipts.find({"consumer": "security_state"}))
    expected = _expected(db, accs)
    bad, broadened = _check(db, expected)
    dry = arun(rebuild(True))
    print("KILL9", {"kills": kills, "events": 600, "receipts": len(receipts), "open_todo": left,
                    "divergent": len(bad), "broadened": broadened, "rebuild_equal": dry["diff"]["equal"]})
    assert kills == 3 and left == 0 and len(receipts) == 600 and all(r["status"] == "applied" for r in receipts)
    assert bad == [] and broadened == 0 and dry["diff"]["equal"]


# ---- an idle consumer makes 0 writes; Q-9 and Q-3 with the second consumer running


def _spawn(db, seconds=60):
    code = ("import asyncio,sys; sys.path.insert(0,'.')\n"
            "from modules.platform_events import consumer, worker\n"
            "async def fake(*a): return None\n"
            "async def on(*_): return True\n"
            "consumer.PROVIDER['send'] = fake; consumer.environment = lambda: 'staging'\n"
            "worker.workers_on = on; worker.projection_on = on\n"
            f"try:\n asyncio.run(asyncio.wait_for(worker.run_forever(), {seconds}))\n"
            "except (asyncio.TimeoutError, TimeoutError):\n pass\n")
    env = {k: v for k, v in os.environ.items() if k != "EVENTS_WORKER_POOL"}
    env.update(DB_NAME=db.name, IDENTITY_DB_NAME=db.name)
    return subprocess.Popen([sys.executable, "-c", code], cwd=str(BACKEND), env=env)


@pytest.mark.load_isolated  # T15-R2: a timing measurement runs alone
def test_idle_projection_consumer_makes_zero_writes(ident):
    db, _, _ = ident
    before = {c: db[c].count_documents({}) for c in db.list_collection_names() if not c.startswith("system.")}
    proc = _spawn(db, seconds=6)
    proc.wait(30)
    after = {c: db[c].count_documents({}) for c in db.list_collection_names() if not c.startswith("system.")}
    assert after == before and after.get(P, 0) == 0 and db.events_leases.count_documents({"kind": "security_state"}) == 0
    print("IDLE", {"seconds": 6, "collections_changed": 0, "projection_leases": 0})


def _surge(db, n, burst, poison_n=0):
    """The real worker (its own process, projection on), n real lock writes in bursts; returns the notice lags and
    the projection lags, each from the outbox row's `at`."""
    accs = make(db, n)
    if poison_n:
        t14.poison(db, "acc_00000000000000000000000000", poison_n, type="identity.bogus")
    t14._quiet(db)  # T15-R2: start from a quiet mongod
    proc = _spawn(db, seconds=90)
    try:
        time.sleep(2)

        async def go(d):
            for i in range(0, n, burst):
                await asyncio.gather(*(security.lock(d, a, "compromised", "tests") for a in accs[i:i + burst]))
                await asyncio.sleep(0.1)
            t0 = time.monotonic()
            while (await d.events_receipts.count_documents({"consumer": "security_notice", "status": "applied"}) < n
                   or await d.events_receipts.count_documents({"consumer": "security_state", "status": "applied"}) < n
                   or await d.events_dlq.count_documents({}) < poison_n) and time.monotonic() - t0 < 60:
                await asyncio.sleep(0.1)
        arun(go)
    finally:
        proc.terminate()
        proc.wait(10)
    at = {o["_id"]: o["at"] for o in db.events_outbox.find({"entity_id": {"$in": accs}}, {"at": 1})}
    notice = sorted((r["sent_at"] - at[r["event_id"]]).total_seconds() for r in db.events_receipts.find(
        {"consumer": "security_notice", "status": "applied"}))
    proj = sorted((r["updated_at"] - at[r["event_id"]]).total_seconds() for r in db.events_receipts.find(
        {"consumer": "security_state", "status": "applied"}))
    return notice, proj


def _p(xs, q):
    return round(xs[int(q * (len(xs) - 1))], 3)


@pytest.mark.load_isolated  # T15-R2: a timing measurement runs alone
def test_q9_lag_with_the_projection_consumer_running(ident):
    db, _, _ = ident
    notice, proj = _surge(db, 200, 200)
    print("Q-9", {"events": 200, "notice_p50_s": _p(notice, 0.5), "notice_p95_s": _p(notice, 0.95),
                  "projection_p50_s": _p(proj, 0.5), "projection_p95_s": _p(proj, 0.95),
                  "contract_violations": db.events_dlq.count_documents({})})
    assert len(notice) == len(proj) == 200 and _p(notice, 0.95) < 5 and _p(proj, 0.95) < 5
    assert db.events_dlq.count_documents({}) == 0 and db[P].count_documents({"locked": True}) == 200


@pytest.mark.perf  # T18-R2 (D-67): a real-time 2,000+ event surge; the perf profile only, never the default suite
@pytest.mark.load_isolated  # T15-R2: a timing measurement runs alone
def test_q3_notice_lag_must_holds_beside_the_projection_consumer(ident):
    """T14 Q-3 re-run (2,000 real lock writes in 20 bursts beside 500 poison rows) with the second consumer on.

    T18-R3 (D-70): first an unmeasured warm-up surge, as JRN-20 has (D-64). The first surge in a fresh test database
    also creates its collections and indexes under load; the D-69 probe saw it at p95 7.1 s once in 6 runs against
    4.1-4.9 s otherwise. It is reported as `warmup_p95_s` and not measured. The 5 s Must is unchanged."""
    db, _, _ = ident
    warm, _ = _surge(db, 2000, 100, poison_n=t14.POISON_N)
    for c in (*t14.RESET, "contracts_proj_security_state"):
        db[c].delete_many({})
    notice, proj = _surge(db, 2000, 100, poison_n=t14.POISON_N)
    dead = db.events_dlq.count_documents({"reason": "unknown_type"})
    print("Q-3", {"healthy": len(notice), "poison_dead_lettered": dead, "warmup_p95_s": _p(warm, 0.95),
                  "notice_p50_s": _p(notice, 0.5),
                  "notice_p95_s": _p(notice, 0.95), "projection_applied": len(proj),
                  "projection_p95_s": _p(proj, 0.95)})
    assert len(notice) == 2000 and dead == t14.POISON_N and len(proj) == 2000
    assert _p(notice, 0.95) < 5  # the T14 Q-3 Must (5 s) still holds with the projection running
