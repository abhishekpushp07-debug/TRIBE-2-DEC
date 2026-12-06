"""Tribe 15 P1 · CS-217: the event schema registry, its CI gate and the relay's runtime validation.

REQ-34..REQ-38; JRN-30..JRN-33; Q-1, Q-2, Q-8, Q-9.
"""
import pytest
import asyncio
import dataclasses
import json
import logging
import statistics
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from modules.identity import security  # noqa: E402
from modules.identity.tests.support import ident  # noqa: E402,F401
from modules.platform_api import contract  # noqa: E402
from modules.platform_contracts import gate, registry  # noqa: E402
from modules.platform_contracts.registry import Field  # noqa: E402
from modules.platform_events import dlq, producer, relay  # noqa: E402
from tests.test_t13_p2_consumer import Fake, arun, make  # noqa: E402
from tests.test_t14_p2_dlq import spawn_worker  # noqa: E402

T = "identity.account_locked"


def relay_pass(d):
    async def go(d):
        f = await relay.acquire(d, "t", 5)
        out = await relay.relay_once(d, f, limit=1000)
        await relay.release(d, "t", f)
        return out
    return go(d)


def _with(t=T, **changes):
    reg = dict(registry.REGISTRY)
    reg[t] = dataclasses.replace(reg[t], **changes)
    return reg


def _add_field(f, t=T):
    return _with(t, fields=registry.REGISTRY[t].fields + (f,))


# ---- JRN-30, REQ-34, REQ-38: the gate on the current code


def test_jrn30_gate_on_current_code_has_zero_findings_and_reports_every_type():
    assert gate.findings() == [] and contract.gate() == []
    rep = gate.report()
    assert set(rep) == set(producer.TYPES) == set(registry.REGISTRY)
    for t, r in rep.items():
        storage = t.startswith(("storage.", "profile.", "policy.", "moderation.action"))  # T16-T18 P1, T19 P3a-2: no consumer yet
        want = {"storage": "platform_storage", "profile": "profile", "policy": "relationships", "moderation": "safety",
                "trust": "trust"}.get(t.split(".")[0], "identity")  # T21 P3: trust.revoked
        assert r["version"] == 1 and r["producer"] == want and r["data_class"] == "ids_only"
        assert r["ordering"] == ["entity_id", "rev"] and r["retention_days"] == 90
        notice_only = t.startswith("identity.deletion_")  # T18 P3a: the deletion notices go to security_notice only
        triage = t == "moderation.report_received"  # T19 P2: the report event goes to safety_triage only
        revoked = t == "trust.revoked"  # T21 P3: the revocation event goes to revocation_fanout only
        want_c = ({} if storage else {"safety_triage": [1]} if triage else {"revocation_fanout": [1]} if revoked
                  else {"security_notice": [1]} if notice_only else {"security_notice": [1], "security_state": [1]})
        assert set(r["fields"]) == {*producer.EVENT_KEYS, "v"} and r["consumers"] == want_c  # T15 P5
        assert r["max_size_bytes"] <= r["size_limit_bytes"] == 512 and r["consumer_count"] == len(want_c)
    print("JRN-30", {t: (r["max_size_bytes"], r["consumer_count"]) for t, r in rep.items()})
    out = json.loads(__import__("subprocess").run([sys.executable, "-m", "modules.platform_api.contract", "check"],
                                                 cwd=str(BACKEND), capture_output=True, text=True).stdout)
    assert out["ok"] is True and set(out["events"]) == set(registry.REGISTRY)  # the same `contract check`


# ---- JRN-31, JRN-32, REQ-35, REQ-36, Q-2: 10 seeded bad changes, each caught with its own named finding

CODE = gate._code()
MUTATIONS = {
    "raw_text_field": (dict(registry=_add_field(Field("note", "text", 200))), "forbidden_field"),
    "email_field": (dict(registry=_add_field(Field("email", "entity_id", 32))), "forbidden_field"),
    "ip_field": (dict(registry=_add_field(Field("ip", "event_id", 30))), "forbidden_field"),
    "unregistered_type": (dict(code={**CODE, "types": CODE["types"] + ("identity.profile_viewed",)}),
                          "unregistered_type"),
    "unregistered_field": (dict(code={**CODE, "keys": CODE["keys"] + ("source_ref",)}), "unregistered_field"),
    "oversize": (dict(registry=_add_field(Field("trace", "event_id", 400))), "oversize"),
    "consumer_version_break": (dict(registry=_with(version=2, consumers={"security_notice": (1, 2)})),
                               "consumer_incompatible"),
    "consumer_missing": (dict(registry=_with(consumers={})), "consumer_unregistered"),
    "removed_field": (dict(registry=_with(fields=tuple(f for f in registry.REGISTRY[T].fields if f.name != "v"))),
                      "removed_field"),
    "data_class_broadened": (dict(registry=_with(data_class="restricted")), "data_class_broadened"),
}


def test_jrn31_jrn32_q2_ten_mutations_each_fail_the_gate_with_a_named_finding():
    caught = {}
    for name, (kw, code) in MUTATIONS.items():
        found = gate.findings(**kw)
        caught[name] = sorted({f["code"] for f in found})
        assert code in caught[name], (name, found)
        assert all(f["event_type"] for f in found)
    print("Q-2", {"mutations": len(MUTATIONS), "missed": 0, "codes": caught})
    assert len(MUTATIONS) == 10


def test_the_release_gate_runs_the_event_gate(monkeypatch):
    monkeypatch.setattr(producer, "TYPES", producer.TYPES + ("identity.debug_dump",))
    found = contract.gate()
    assert {"kind": "event_contract", "code": "unregistered_type", "event_type": "identity.debug_dump"} in found


def test_q1_no_registered_field_can_hold_personal_data_or_free_text():
    risky = [(t, f.name) for t, c in registry.REGISTRY.items() for f in c.fields
             if c.data_class == "ids_only" and (f.type not in registry.ID_SAFE_TYPES or registry.FORBIDDEN_NAME.search(f.name))]
    assert risky == []


# ---- JRN-33, REQ-37: a contract-breaking event at runtime is dead-lettered; no values logged; the write stands


def test_jrn33_runtime_violation_is_dead_lettered_without_values_and_the_write_succeeds(ident, caplog):
    db, _, _ = ident
    a, b = make(db, 2)
    email = db.identity_accounts.find_one({"_id": a})["email"]
    for x in (a, b):
        arun(lambda d, x=x: security.lock(d, x, "compromised", "tests"))
    assert db.identity_accounts.find_one({"_id": a})["security_state"] == "LOCKED"  # the user's write committed
    # a risky change: raw text and the address embedded "for easier debugging", plus an unregistered type
    db.identity_accounts.update_one({"_id": a}, {"$set": {"pending_events.0.email": email,
                                                          "pending_events.0.note": "raw debug text 482913"}})
    db.identity_accounts.update_one({"_id": a}, {"$push": {"pending_events": {
        "event_id": producer.event_id(), "type": "identity.debug_dump", "entity_id": a, "rev": 9,
        "at": datetime.now(timezone.utc)}}})
    db.identity_accounts.update_one({"_id": b}, {"$push": {"pending_events": {  # no event_id at all
        "type": T, "entity_id": b, "rev": 9, "at": datetime.now(timezone.utc)}}})
    with caplog.at_level(logging.DEBUG, logger="platform_events"):
        stats = arun(relay_pass)
    assert stats["contract_violation"] == 3 and stats["moved"] == 1  # b's valid lock event still delivered
    dead = list(db.events_dlq.find({"reason": "contract_violation"}))
    assert len(dead) == 3 and all(e["consumer"] == "relay" and e["state"] == "open" for e in dead)
    codes = sorted(sorted(e["violations"]) for e in dead)
    assert ["forbidden_field:email", "forbidden_field:note"] in codes and ["unregistered_type"] in codes
    assert ["missing_field:event_id"] in codes
    text = json.dumps(dead, default=str) + caplog.text
    assert email not in text and "482913" not in text and "raw debug" not in text and "@" not in text
    assert {e["type"] for e in dead} <= {T, None}  # an unregistered type's value is not stored either
    assert db.events_outbox.count_documents({"entity_id": a}) == 0
    assert db.identity_accounts.count_documents({"pending_events": {"$exists": True}}) == 0  # nothing loops
    again = arun(relay_pass)
    assert again["contract_violation"] == 0 and db.events_dlq.count_documents({}) == 3
    refused = dlq.requeue(db, dead[0]["_id"], "tests", "t15")
    assert refused == {"refused": "contract_violation"}


# ---- Q-8: validation overhead per event; Q-9: lag


@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_q8_validation_adds_well_under_2ms_per_event(ident):
    db, _, _ = ident
    accs = make(db, 1000)
    now = datetime.now(timezone.utc)
    evs = [{"event_id": producer.event_id(), "type": T, "entity_id": a, "rev": 1, "at": now} for a in accs]
    times = []
    for ev in evs:
        t0 = time.perf_counter()
        assert registry.validate(ev) == []
        times.append((time.perf_counter() - t0) * 1000)
    times.sort()
    p50, p95, p99 = (times[int(q * (len(times) - 1))] for q in (0.5, 0.95, 0.99))
    print("Q-8", {"events": 1000, "p50_ms": round(p50, 4), "p95_ms": round(p95, 4), "p99_ms": round(p99, 4),
                  "mean_ms": round(statistics.mean(times), 4)})
    assert p95 < 2  # Must 2 ms (plan 0.5 ms)


@pytest.mark.load_isolated  # T15-R2: a timing measurement runs alone
def test_q9_lag_200_events_through_the_worker(ident):
    db, _, _ = ident
    accs = make(db, 200)
    proc = spawn_worker(db, seconds=60)
    try:
        time.sleep(2)

        async def go(d):
            for a in accs:
                await security.lock(d, a, "compromised", "tests")
            t0 = time.monotonic()
            while await d.events_receipts.count_documents({"status": "applied"}) < 200 and time.monotonic() - t0 < 30:
                await asyncio.sleep(0.05)
        arun(go)
    finally:
        proc.terminate()
        proc.wait(10)
    at = {o["_id"]: o["at"] for o in db.events_outbox.find({}, {"at": 1})}
    lags = sorted((r["sent_at"] - at[r["event_id"]]).total_seconds()
                  for r in db.events_receipts.find({"status": "applied"}))
    p95 = lags[int(0.95 * (len(lags) - 1))]
    print("Q-9", {"events": len(lags), "p50_s": round(lags[len(lags) // 2], 3), "p95_s": round(p95, 3),
                  "contract_violations": db.events_dlq.count_documents({})})
    assert len(lags) == 200 and p95 < 5 and db.events_dlq.count_documents({}) == 0
