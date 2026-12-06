"""Tribe 14 batch B helpers: throwaway harness DBs (tribe_harness_tscheck_*), fake provider, IDs/counts only."""
import time
import uuid
from datetime import datetime, timedelta, timezone

import t14
from t14 import ops_rc, mdb, sink_lines, harness_name, drop, run_harness  # noqa: F401

C = "security_notice"
DLQ_KEYS = {"_id", "consumer", "event_id", "entity_id", "type", "reason", "attempts", "state", "at", "updated_at",
            "audit"}


def now():
    return datetime.now(timezone.utc)


def acc_id():
    return "acc_" + uuid.uuid4().hex[:26].upper()


def make_accounts(d, n):
    ids = [acc_id() for _ in range(n)]
    d.identity_accounts.insert_many([{"_id": a, "primary_identity": f"email_otp:tscheck-t14b-{a.lower()}@example.com",
                                      "email": f"tscheck-t14b-{a.lower()}@example.com", "age_state": "ADULT",
                                      "policy_epoch": 0, "security_state": "ACTIVE", "security_version": 1,
                                      "identities_version": 0, "schema_v": 1} for a in ids])
    return ids


def missed_rows(d, accs, at=None):
    """Outbox rows the live consumer never handled (no todo, no receipt): what a replay is for."""
    from modules.platform_events.producer import event_id
    rows = [{"_id": event_id(), "type": "identity.account_locked", "entity_id": a, "rev": 1,
             "at": at or now() - timedelta(hours=2), "source": "identity_accounts", "moved_at": now(), "fence": 1}
            for a in accs]
    for i in range(0, len(rows), 1000):
        d.events_outbox.insert_many(rows[i:i + 1000])
    return [r["_id"] for r in rows]


def base(dbn, sink):
    return ["--operator", "tscheck-sdet", "--reason", "operator_test", "--db", dbn, "--fake-provider", sink]


def dry_and_inspect(dbn, sink):
    rc, out, err = ops_rc("replay", "--dry-run", "--from=-1d", *base(dbn, sink))
    assert rc == 0, (out, err)
    run = out["_id"]
    rc, ins, err = ops_rc("replay", "--inspect", run, *base(dbn, sink))
    assert rc == 0, (ins, err)
    return run, ins


def p95(xs):
    xs = sorted(xs)
    return xs[int(0.95 * (len(xs) - 1))]


def wait(fn, timeout=60, step=0.05):
    end = time.time() + timeout
    while time.time() < end:
        v = fn()
        if v:
            return v
        time.sleep(step)
    return fn()
