"""Tribe 15 P4 · CS-220: producer/reader lineage and the direct-access gate (REQ-46..REQ-48; JRN-40..JRN-42).

Also confirms root's P3 acceptance condition: the requeue of a held `schema_refused` entry still obeys the
restriction watermark and the other final-receipt rules.
"""
import pytest  # noqa: E402  T17-R2: the load_isolated marker
import json
import logging
import statistics
import subprocess
import sys
import time
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]

from modules.identity import public as identity_public, security  # noqa: E402
from modules.identity.tests.support import ident  # noqa: E402,F401
from modules.platform_contracts import adapters, gate, lineage  # noqa: E402
from modules.platform_events import consumer, dlq, restrictions  # noqa: E402
from tests import test_t13_p2_consumer as t13  # noqa: E402
from tests.test_t13_p2_consumer import Fake, arun, make, move_and_consume  # noqa: E402
from tests.test_t15_p3_adapters import old_rows  # noqa: E402

T = "identity.account_locked"


def lineage_cli(*args):
    return subprocess.run([sys.executable, "-m", "modules.platform_events.ops", "lineage", *args],
                          cwd=BACKEND, capture_output=True, text=True, timeout=60)


# ---- JRN-40, REQ-46: ops lineage --type, generated from the registry and code; no data values; runtime


@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_jrn40_lineage_for_a_type_is_generated_and_holds_no_values():
    times = []
    for _ in range(5):
        t0 = time.perf_counter()
        r = lineage_cli("--type", T, "--json")
        times.append(time.perf_counter() - t0)
        assert r.returncode == 0, r.stderr
    out = json.loads(r.stdout)
    c = out["event_types"][T]
    assert list(out["event_types"]) == [T]
    assert c["producer"] == "identity" and c["adapters"] == ["v0->v1"] and c["old_versions"] == [0]
    assert c["consumers"] == {"security_notice": {"module": "platform_events", "accepts": [1]},
                              "security_state": {"module": "platform_events", "accepts": [1]}}  # T15 P5
    assert {"identity", "platform_events"} <= set(out["modules"])
    assert "identity_accounts" in out["modules"]["identity"]["writes"]
    assert {"events_outbox", "events_receipts"} <= set(out["modules"]["platform_events"]["reads"])
    from modules.platform_release import info
    assert out["release"]["manifest_id"] == info.serving()["manifest_id"] and out["release"]["manifest_id"]
    # generated, not hand-written: the scan matches what the code really does
    assert lineage.scan(fresh=True)["platform_events"]["files"]["events_receipts"]
    text = lineage_cli("--type", T).stdout + r.stdout + lineage_cli("--collection", "identity_accounts").stdout
    assert "@" not in text and "acc_" not in text and "evt_" not in text  # no data values
    assert "release manifest:" in text and "collection identity_accounts: owner identity" in text
    assert lineage_cli("--type", "nope.nope").returncode != 0
    assert lineage_cli("--collection", "nope").returncode != 0
    p95 = sorted(times)[-1]
    print("LINEAGE", {"runs": 5, "p50_s": round(statistics.median(times), 3), "max_s": round(p95, 3)})
    assert p95 < 5


# ---- JRN-41, REQ-47: a non-identity module reading identity_accounts directly fails the gate


def _tree(tmp: Path, peek: str):
    for m, src in {"identity": "def w(d):\n    d.identity_accounts.insert_one({})\n", "reports": peek}.items():
        (tmp / m).mkdir()
        (tmp / m / "__init__.py").write_text("")
        (tmp / m / "x.py").write_text(src)


def test_jrn41_direct_read_of_identity_accounts_fails_unless_allowlisted_with_a_reason(tmp_path, monkeypatch):
    monkeypatch.setattr(lineage, "MODULES", tmp_path)
    for i, peek in enumerate(["def r(d):\n    return d.identity_accounts.find_one({})\n",
                              "ACC = 'identity_accounts'\ndef r(db):\n    return db[ACC].count_documents({})\n"]):
        root = tmp_path / str(i)
        root.mkdir()
        _tree(root, peek)
        monkeypatch.setattr(lineage, "MODULES", root)
        s = lineage.scan(fresh=True)
        assert [f["code"] for f in lineage.direct_access(s, {})] == ["direct_access:reports->identity_accounts"]
        blank = {"reports->identity_accounts": {"reason": " ", "files": ["x.py"]}}
        other = {"reports->identity_accounts": {"reason": "a reason", "files": ["y.py"]}}
        ok = {"reports->identity_accounts": {"reason": "a reason", "files": ["x.py"]}}
        assert lineage.direct_access(s, blank) and lineage.direct_access(s, other)
        assert lineage.direct_access(s, ok) == [] and lineage.stale_allowlist(s, ok) == []
        assert lineage.stale_allowlist(s, other)[0]["code"] == "allowlist_stale:reports->identity_accounts"
    lineage.scan(fresh=True)


def test_real_tree_gate_is_green_and_every_entry_has_a_reason():
    lineage._scan_cached.cache_clear()
    monkey_free = lineage.scan(fresh=True)
    assert gate.findings() == []
    al = lineage.allowlist()
    assert al and all(e["reason"].strip() and e["files"] for e in al.values())
    codes = [f["code"] for f in lineage.direct_access(monkey_free, {})]
    assert "direct_access:platform_events->identity_accounts" in codes  # the gate really looks: green only via the list


# ---- REQ-48, JRN-42: the consumer uses identity's public lookup; behaviour identical


def test_req48_consumer_no_longer_reads_identity_accounts_and_its_entry_is_gone():
    s = lineage.scan(fresh=True)
    assert "consumer.py" not in s["platform_events"]["files"]["identity_accounts"]
    assert "consumer.py" not in lineage.allowlist()["platform_events->identity_accounts"]["files"]
    src = (BACKEND / "modules/platform_events/consumer.py").read_text()
    assert "identity_accounts" not in src and "identity_public.main_email_for" in src
    stale = {"platform_events->identity_accounts": {"reason": "old", "files": ["consumer.py", "relay.py"]}}
    assert lineage.stale_allowlist(s, stale)[0]["files"] == ["consumer.py"]  # a re-added entry would be stale


def test_jrn42_lock_after_the_move_same_notice_applied_and_no_email_in_logs(ident, monkeypatch, caplog):
    db, _, _ = ident
    caplog.set_level(logging.DEBUG)
    t13.test_jrn4_lock_sends_one_plain_bilingual_notice_and_an_applied_receipt(ident, monkeypatch)
    db.events_receipts.delete_many({})
    t13.test_preview_refuses_non_test_addresses_and_keeps_a_send_budget(ident, monkeypatch)
    [acc] = make(db, 1)
    found = arun(lambda d: identity_public.main_email_for(d, acc))
    assert found.email and found.email not in repr(found) and found.security_version == 0
    assert arun(lambda d: identity_public.main_email_for(d, "acc_missing")) is None
    app_logs = [r.getMessage() for r in caplog.records if not r.name.startswith("pymongo")]
    assert app_logs is not None and not any("@" in m for m in app_logs)


# ---- P3 acceptance condition: a held entry's requeue still obeys the watermark and final-receipt rules


def test_held_requeue_obeys_watermark_discard_and_final_receipt_rules(ident, monkeypatch):
    db, _, _ = ident
    fake = Fake(monkeypatch)
    ok, restricted_later, discarded, applied = make(db, 4)
    original = adapters.ADAPTERS[(T, 0)]
    monkeypatch.delitem(adapters.ADAPTERS, (T, 0))  # as if v0 had no adapter yet: the v0 rows are held
    old_rows(db, [ok, restricted_later, discarded, applied], v=0)
    arun(move_and_consume)
    entry = {a: db.events_dlq.find_one({"entity_id": a})["_id"] for a in (ok, restricted_later, discarded, applied)}
    assert all(db.events_receipts.find_one({"_id": e})["reason"] == "schema_refused" for e in entry.values())
    monkeypatch.setitem(adapters.ADAPTERS, (T, 0), original)  # an adapter path now exists
    restrictions.restrict(db, restricted_later, "privacy_request", "tests")
    assert dlq.requeue(db, entry[restricted_later], "tests", "p4") == {"refused": "restricted"}
    dlq.discard(db, entry[discarded], "tests", "p4")
    assert dlq.requeue(db, entry[discarded], "tests", "p4") == {"refused": "discarded"}
    db.events_receipts.update_one({"_id": entry[applied]}, {"$set": {"status": "applied", "reason": "sent"}})
    assert dlq.requeue(db, entry[applied], "tests", "p4") == {"refused": "final_receipt"}
    assert dlq.requeue(db, entry[ok], "tests", "p4") == {"requeued": entry[ok]}
    arun(move_and_consume)
    r = db.events_receipts.find_one({"_id": entry[ok]})
    assert (r["status"], r["reason"]) == ("applied", "sent") and len(fake.sent) == 1
    again = dlq.requeue(db, entry[ok], "tests", "p4")
    assert "refused" in again  # once applied, never again
    arun(move_and_consume)
    assert len(fake.sent) == 1
    assert consumer.CONSUMER == "security_notice"
