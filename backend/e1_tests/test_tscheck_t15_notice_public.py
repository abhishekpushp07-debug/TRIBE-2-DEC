"""JRN-42: lock a tscheck account -> same bilingual notice via the fake provider, receipt applied, consumer.py
does not touch identity_accounts, no email in the logs."""
import logging
import time
from pathlib import Path

import t15b


def test_consumer_uses_identity_public():
    from modules.platform_contracts import lineage
    src = Path("/app/backend/modules/platform_events/consumer.py").read_text()
    assert "identity_accounts" not in src and "main_email_for" in src
    assert "consumer.py" not in lineage.scan(fresh=True)["platform_events"]["files"].get("identity_accounts", [])


def test_lock_sends_bilingual_notice_receipt_applied_no_email_logged(monkeypatch, caplog, capfd):
    from modules.identity import security
    fake = t15b.Fake(monkeypatch)
    dbn = t15b.harness_name()
    try:
        d = t15b.mdb(dbn)
        [a] = t15b.make(d, 1)
        d.identity_accounts.update_one({"_id": a}, {"$set": {"security_version": 0}})
        email = d.identity_accounts.find_one({"_id": a})["email"]
        with caplog.at_level(logging.DEBUG):
            t15b.run_harness(dbn, lambda dd: security.lock(dd, a, "compromised", "tscheck-sdet"))
            deadline = time.monotonic() + 60
            while True:
                t15b.run_harness(dbn, lambda dd: t15b.move_and_consume(dd, passes=1))
                r = d.events_receipts.find_one({"entity_id": a})
                if (r and r["status"] not in ("retry", "pending", "processing")) or time.monotonic() > deadline:
                    break
                time.sleep(1)
        assert r and r["status"] == "applied", r
        assert len(fake.sent) == 1 and fake.sent[0]["to"] == email
        from modules.platform_events import consumer
        assert (fake.sent[0]["subject"], fake.sent[0]["html"]) == consumer.notice(t15b.T)
        html = fake.sent[0]["html"]
        assert "Your account was locked to keep it safe" in html and "आपका खाता सुरक्षित रखने के लिए लॉक किया गया" in html
        out, err = capfd.readouterr()
        logs = [x.getMessage() for x in caplog.records if not x.name.startswith("pymongo")]
        assert not any(email in m for m in logs) and email not in out + err
    finally:
        t15b.drop(dbn)
