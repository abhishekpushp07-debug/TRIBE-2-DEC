"""Tribe 21 P0 (D-99): the test-address rule, the audited purge and the session-end account guard."""
import json
import uuid

from e1_tests import devhelp
from tests.harness import account_guard as g


def test_rule_matches_only_the_known_test_sinks():
    yes = ["delivered+t9a-tscheck-x-1a2b@resend.dev", "bounced+x@resend.dev", "tscheck-t14b-a@example.com",
           "x@example.org", "tscheck-1@x.invalid", "a@b.test"]
    no = ["someone@gmail.com", "delivered@resend.dev", "x@resend.dev.evil.com", "x@example.co", "x@notexample.com ",
          "delivered+x@resend.devx", "", None]
    assert all(g.is_test_address(e) for e in yes)
    assert not any(g.is_test_address(e) for e in no)


def test_guard_sweeps_by_id_what_the_session_created_and_never_a_non_test_account(tmp_path, monkeypatch):
    monkeypatch.delenv(g.LEDGER_ENV, raising=False)
    led = tmp_path / "ledger"
    g.start(led)
    try:
        made = devhelp.make_accounts("p0guard", 2)  # via the shared helper: on the ledger
        ids = [a for a, _ in made]
        real = f"acc_p0real_{uuid.uuid4().hex[:8]}"
        c, d = g._db()
        try:  # an account created during the session that is not on a test sink: kept and counted
            d.identity_accounts.insert_one({"_id": real, "email": f"p0-{uuid.uuid4().hex[:6]}@tribe-real.in"})
            # D-101 carry 1 and T21 P3: the sweep also purges the account's trust rows and its revocation entries
            d.trust_abuse_signals.insert_one({"_id": f"report_limit:{ids[0]}", "kind": "report_limit", "account": ids[0]})
            d.trust_revocations.insert_one({"_id": f"rvk_p0guard{uuid.uuid4().hex[:8]}", "cause": "hidden",
                                            "subjects": [ids[0]], "scope": "all", "fields": []})
            assert set(ids) | {real} <= g.created_ids(led)
            assert set(ids) <= {x for line in (led / "created.jsonl").read_text().splitlines() for x in json.loads(line)}
            out = g.finish(led, operator="pytest-p0-guard-test")
            left = d.identity_accounts.count_documents({"_id": {"$in": ids}})
            kept = d.identity_accounts.count_documents({"_id": real})
            trust_left = d.trust_abuse_signals.count_documents({"account": ids[0]}) + \
                d.trust_revocations.count_documents({"subjects": ids[0]})
            audit = d.identity_audit.find_one({"action": "test_hygiene:session_sweep", "operator": "pytest-p0-guard-test"},
                                              sort=[("at", -1)])
        finally:
            d.identity_accounts.delete_one({"_id": real})
            d.trust_abuse_signals.delete_many({"account": {"$in": ids}})
            d.trust_revocations.delete_many({"subjects": {"$in": ids}})
            c.close()
    finally:
        monkeypatch.delenv(g.LEDGER_ENV, raising=False)
    assert out["deleted"] == 2 and out["kept_not_test"] == 1 and out["matched"] == 2
    assert left == 0 and kept == 1 and trust_left == 0 and audit["counts"] == out and audit["rule"] == g.TEST_ADDRESS.pattern
