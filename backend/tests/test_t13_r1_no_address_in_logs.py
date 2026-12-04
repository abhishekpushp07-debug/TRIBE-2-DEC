"""T13-R1: no log line carries an address, not even a masked fragment ("d…@resend.dev").

The logs hold opaque IDs and error classes only (Q-6). This covers the identity, integrations and events platform
log calls, both on the paths that send (code email failures, Google exchanges, security notices) and in the code.
"""
import ast
import logging
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from modules.identity.tests.support import ident  # noqa: E402,F401
from modules.identity.tests.test_google import EX  # noqa: E402
from modules.identity.tests.test_req8_races import REQ, run  # noqa: E402

LOGGED = ("modules/identity", "modules/integrations", "modules/platform_events")


def no_address(records):  # captured at INFO, the app's level (DEBUG adds pymongo's own command dump)
    lines = [r.getMessage() for r in records]
    assert lines, "the path logged nothing; the check would prove nothing"
    hits = [x for x in lines if "@" in x]
    assert hits == [], hits


def test_failed_code_email_logs_the_attempt_and_error_class_only(ident, caplog):
    with caplog.at_level(logging.INFO):
        r = run(lambda c: c.post(REQ, json={"email": "fail-r1@resend.dev"}))  # the fake provider is down
    assert r.status_code == 503
    no_address(caplog.records)
    warn = [x.getMessage() for x in caplog.records if x.name == "identity.email_otp"]
    assert len(warn) == 1 and warn[0].startswith("code email not sent: attempt=") and "error=error:RuntimeError" in warn[0]
    assert "fail-r1" not in caplog.text and "resend" not in caplog.text


def test_google_exchange_logs_no_address(ident, caplog):
    _, _, users = ident
    users["sid-r1"] = {"id": "g-subject-r1", "email": "Rhea.R1@Example.com", "name": "Rhea"}
    with caplog.at_level(logging.INFO):
        r = run(lambda c: c.post(EX, json={"session_id": "sid-r1"}))
    assert r.status_code == 200
    no_address(caplog.records)
    assert "rhea" not in caplog.text.lower() and "example" not in caplog.text.lower()


def test_no_log_call_formats_an_address():
    """Statically: no log call in these modules passes an email or a masked email as an argument."""
    bad = []
    for root in LOGGED:
        for p in (BACKEND / root).rglob("*.py"):
            if "/tests/" in str(p):
                continue
            for node in ast.walk(ast.parse(p.read_text())):
                if (isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute)
                        and node.func.attr in ("debug", "info", "warning", "error", "exception", "critical")
                        and isinstance(node.func.value, ast.Name) and node.func.value.id in ("log", "logger", "logging")):
                    fmt = ast.unparse(node.args[0]) if node.args else ""
                    args = " ".join(ast.unparse(a) for a in [*node.args[1:], *node.keywords])
                    if "@" in fmt or "email" in args.lower().replace("emergent_email", "") or "mask" in args:
                        bad.append(f"{p.relative_to(BACKEND)}:{node.lineno}: {ast.unparse(node)}")
    assert bad == [], bad
