"""T14 JRN-12: 8-day window -> window_too_wide; >10,000 events -> too_many_events; no run created."""
from datetime import datetime, timedelta, timezone

import t14


def test_window_and_event_bounds_refused():
    dbn = t14.harness_name()
    try:
        d = t14.mdb(dbn)
        now = datetime.now(timezone.utc)
        d.events_outbox.insert_many([{"_id": f"evt_tscheck{i:06d}", "entity_id": f"tscheck-ent-{i}",
                                      "type": "identity.account_locked", "rev": 1, "at": now - timedelta(minutes=5),
                                      "v": 1} for i in range(10_001)])
        base = ["--operator", "tscheck-sdet", "--reason", "operator_test", "--db", dbn]
        rc, out, err = t14.ops_rc("replay", "--dry-run", "--from=-8d", *base)
        assert rc == 3 and out.get("refused") == "window_too_wide", (rc, out, err)
        rc2, out2, err2 = t14.ops_rc("replay", "--dry-run", "--from=-1d", *base)
        assert rc2 == 3 and out2.get("refused") == "too_many_events", (rc2, out2, err2)
        assert d.events_replay_runs.count_documents({}) == 0
        print("refusals", out, out2)
    finally:
        t14.drop(dbn)
