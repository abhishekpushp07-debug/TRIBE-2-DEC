"""Tribe 5 P3: changes, audit, expiry limits, emergency off across two instances (in-process, throwaway DB)."""
import re
import uuid
from datetime import timedelta
from pathlib import Path

import pytest
from dotenv import dotenv_values
from pymongo import MongoClient

from tests.harness.quiet_db import quiet_db

from modules.platform_flags import cli, store
from modules.platform_flags.evaluate import Context, evaluate

ENV = dotenv_values(Path(cli.__file__).resolve().parents[2] / ".env")
CTX = Context("preview", "CAMPUS_A", "1.0.0")


@pytest.fixture()
def db():
    name = f"tribe_harness_flags_{uuid.uuid4().hex[:8]}"
    m = MongoClient(ENV["MONGO_URL"], tz_aware=True)
    with quiet_db():
        yield m[name]
        m.drop_database(name)


def _snap(d):
    return {"rules": list(d.flags_rules.find({}, {"_id": 0})), "emergency": list(d.flags_emergency.find({"active": True}, {"_id": 0}))}


def test_set_writes_rule_audit_and_epoch(db):
    cli.set_rule(db, "platform.flag_probe", "campus", "campus_a", True, "owner", "pilot", "2m")
    a = list(db.flags_audit.find({}, {"_id": 0}))
    assert len(a) == 1 and a[0]["operator"] == "owner" and a[0]["old"] is None and a[0]["new"] is True
    assert a[0]["match"] == "CAMPUS_A" and db.flags_meta.find_one({"_id": "epoch"})["n"] == 1
    cli.set_rule(db, "platform.flag_probe", "campus", "CAMPUS_A", False, "owner", "undo", "2m")
    assert list(db.flags_audit.find({}, {"_id": 0}).sort("at", 1))[1]["old"] is True


def test_override_expiry_applies(db):
    now = cli._now()
    cli.set_rule(db, "platform.flag_probe", "campus", "CAMPUS_A", True, "owner", "pilot", "2m", now=now)
    assert evaluate("platform.flag_probe", CTX, _snap(db), now + timedelta(minutes=1)) is True
    assert evaluate("platform.flag_probe", CTX, _snap(db), now + timedelta(minutes=2, seconds=1)) is False


@pytest.mark.parametrize("kw, msg", [
    ({"expires_in": "31d"}, "within 30 days"),
    ({"expires_in": None}, "must expire"),
    ({"expires_in": "soon"}, "expiry must look like"),
    ({"key": "nope.nope"}, "unknown key"),
    ({"match": "lower case!"}, "invalid campus"),
    ({"operator": ""}, "operator and reason"),
])
def test_changes_refused(db, kw, msg):
    args = {"key": "platform.flag_probe", "scope": "campus", "match": "CAMPUS_A", "value": True, "operator": "owner",
            "reason": "r", "expires_in": "2m"} | kw
    with pytest.raises(cli.ChangeRefused, match=msg):
        cli.set_rule(db, **args)
    assert db.flags_audit.count_documents({}) == 0


def test_emergency_by_key_and_risk_with_safety_exempt(db):
    cli.set_rule(db, "platform.flag_probe", "environment", "preview", True, "owner", "on")
    cli.set_rule(db, "confessions.anonymous", "environment", "preview", True, "owner", "on")
    cli.emergency(db, True, "owner", "incident", key="platform.flag_probe")
    cli.emergency(db, True, "owner", "incident", risk="protected")
    for refused in ({"key": "safety.reporting"}, {"risk": "safety"}):  # Tribe 6 REQ-1: never switched off
        with pytest.raises(cli.ChangeRefused, match="safety class"):
            cli.emergency(db, True, "owner", "incident", **refused)
    with pytest.raises(cli.ChangeRefused, match="safety class"):
        cli.set_rule(db, "safety.reporting", "environment", "preview", False, "owner", "off")
    s, now = _snap(db), cli._now()
    assert evaluate("platform.flag_probe", CTX, s, now) is False
    assert evaluate("confessions.anonymous", CTX, s, now) is False
    assert evaluate("safety.reporting", CTX, s, now) is True
    cli.emergency(db, False, "owner", "resolved", key="platform.flag_probe")
    assert evaluate("platform.flag_probe", CTX, _snap(db), cli._now()) is True
    assert [e["action"] for e in db.flags_audit.find().sort("at", 1)][-1] == "emergency-clear"


def test_audit_is_append_only_in_code():
    src = (Path(cli.__file__)).read_text() + (Path(store.__file__)).read_text()
    assert not re.search(r"flags_audit\.(update|replace|delete|find_one_and|bulk_write|drop)", src)
