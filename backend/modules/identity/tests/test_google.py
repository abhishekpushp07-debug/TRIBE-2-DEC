"""Tribe 8 P3 (REQ-11, REQ-12, JRN-6 backend half): Google sign-in exchange with a fake Google (tests only)."""
from modules.identity.tests.support import ident, run  # noqa: F401  (fixture)

EX = "/api/v1/auth/google/exchange"


def test_exchange_issues_a_ticket_and_discards_the_emergent_token(ident):
    db, _, users = ident
    users["sid-1"] = {"id": "g-subject-1", "email": "Gita@Example.com", "name": "Gita"}
    r = run(lambda c: c.post(EX, json={"session_id": "sid-1"}))
    assert r.status_code == 200 and r.headers["cache-control"] == "no-store"
    body = r.json()
    assert body["status"] == "verified" and body["needs_age_confirmation"] is True and len(body["ticket"]) >= 40
    stored = str(list(db.identity_tickets.find()))
    assert "emergent-session-token-discarded" not in stored and "emergent-session-token" not in r.text
    assert body["ticket"] not in stored
    t = db.identity_tickets.find_one()
    assert (t["provider"], t["subject"], t["email"]) == ("google", "g-subject-1", "gita@example.com")


def test_existing_email_account_is_known(ident):
    db, _, users = ident
    db.identity_accounts.insert_one({"_id": "acc_K", "email": "known@example.com", "primary_identity": "email_otp:known@example.com",
                                     "age_state": "AGE_DECLARED", "policy_epoch": 0})
    users["sid-2"] = {"id": "g-2", "email": "known@example.com"}
    assert run(lambda c: c.post(EX, json={"session_id": "sid-2"})).json()["needs_age_confirmation"] is False


def test_cancelled_or_failed_flow_writes_nothing(ident):
    db, _, users = ident
    users["no-email"] = {"id": "g-3", "email": ""}
    users["no-subject"] = {"id": "", "email": "x@example.com"}
    for sid in ("unknown-or-cancelled", "no-email", "no-subject"):
        r = run(lambda c, s=sid: c.post(EX, json={"session_id": s}))
        assert r.status_code == 400 and r.json()["title"] == "Google sign-in didn't finish. Try again.", sid
    assert db.identity_tickets.count_documents({}) == 0 and db.identity_accounts.count_documents({}) == 0


def test_kill_switch_and_flag_off(ident):
    from modules.platform_flags import cli as flags_cli
    db, _, users = ident
    users["sid-4"] = {"id": "g-4", "email": "k@example.com"}
    flags_cli.set_rule(db, "integrations.google_signin", "environment", "preview", False, "tests", "kill")
    assert run(lambda c: c.post(EX, json={"session_id": "sid-4"})).status_code == 400  # kill switch: the flow cannot finish
    flags_cli.set_rule(db, "identity.google", "environment", "preview", False, "tests", "off")
    assert run(lambda c: c.post(EX, json={"session_id": "sid-4"})).status_code == 404
