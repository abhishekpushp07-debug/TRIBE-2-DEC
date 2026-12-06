"""T13 JRN-1: adding a backup email over HTTP emits one identity.method_added event (pending -> outbox, IDs only)."""
import re
import uuid

import httpx
import pytest

import devhelp as dh
import t13

ULID = re.compile(r"^evt_[0-9A-HJKMNP-TV-Z]{26}$")


def test_backup_email_add_emits_one_event_then_lands_in_outbox_once():
    aid, [(sid, tok)] = dh.make_account("t13-jrn1", ["ios"])
    d = t13.db()
    try:  # D-49 rule: a test that pauses the shared preview workers resumes them in `finally`
        t13.pause("relay")
        email = f"delivered+tscheck-t13-jrn1-{uuid.uuid4().hex[:8]}@resend.dev"
        code = dh.scoped_code(email, sid)
        with httpx.Client(timeout=20) as c:
            m0 = c.get(f"{dh.API}/auth/methods", headers=dh.auth(tok))
            if m0.status_code == 404:
                pytest.skip("backup methods flag off")
            r = c.post(f"{dh.API}/auth/methods/email/verify", headers=dh.auth(tok), json={"email": email, "code": code})
        assert r.status_code == 200, r.text[:200]
        body = r.json()
        # unchanged Tribe 9 shape: {methods:[...]} with one more entry, no event fields leaking into the API
        assert set(body) == set(m0.json()), (sorted(body), sorted(m0.json()))
        assert len(body["methods"]) == len(m0.json()["methods"]) + 1
        assert "event" not in r.text and "evt_" not in r.text
        acc = d.identity_accounts.find_one({"_id": aid}, {"pending_events": 1})
        evs = [e for e in acc.get("pending_events", []) if e["type"] == "identity.method_added"]
        assert len(evs) == 1, acc.get("pending_events")
        ev = evs[0]
        assert set(ev) == {"event_id", "type", "entity_id", "rev", "at"}, sorted(ev)
        assert ULID.match(ev["event_id"]) and ev["entity_id"] == aid
        assert d.events_outbox.count_documents({"_id": ev["event_id"]}) == 0  # still pending while relay paused
        print("POST /auth/methods/email/verify 200 keys", sorted(body), "pending", ev["event_id"], "rev", ev["rev"])
    finally:
        t13.resume("relay")
    row = t13.wait_for(lambda: d.events_outbox.find_one({"_id": ev["event_id"]}))
    assert row, "event never reached events_outbox"
    assert d.events_outbox.count_documents({"_id": ev["event_id"]}) == 1
    assert row["type"] == "identity.method_added" and row["entity_id"] == aid and row["rev"] == ev["rev"]
    assert email not in str(row) and "@" not in str(row), "PII in outbox row"
    acc = t13.wait_for(lambda: "pending_events" not in d.identity_accounts.find_one({"_id": aid}) or None)
    assert acc, "pending not cleared"
    print("outbox row keys", sorted(row))
