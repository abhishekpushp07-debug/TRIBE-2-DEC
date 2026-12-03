import json
import os
import subprocess

from conftest import API  # noqa: F401

PY = "/root/.venv/bin/python"
PROVIDERS = ["emergent.email", "emergent.push", "google.signin", "aws.s3", "video", "live", "google.drive", "aitools.link"]


def ops(*a):
    return subprocess.run([PY, "-m", "modules.integrations.ops", *a], cwd="/app/backend",
                          capture_output=True, text=True, timeout=60)


def _secrets():
    vals = []
    for line in open("/app/backend/.env"):
        if "=" in line and any(k in line.upper() for k in ("SECRET", "KEY", "TOKEN", "PASSWORD")):
            v = line.split("=", 1)[1].strip().strip('"')
            if len(v) >= 8:
                vals.append(v)
    return vals


def test_registry_details_per_provider():
    st = json.loads(ops("status").stdout)
    assert set(PROVIDERS + ["test.webhook"]) <= set(st), list(st)
    assert st["aws.s3"] == "blocked: needs owner account"
    out = ops("status").stdout
    for p in PROVIDERS + ["test.webhook"]:
        cu = ops("custody", "--provider", p).stdout
        out += cu
        d = json.loads(cu)
        for k in ("region", "account_owner", "kill_switch", "data_sent", "data_received"):
            assert k in d, (p, k)
        assert all(isinstance(x, str) and len(x) > 1 for x in d["data_received"]), (p, d["data_received"])
    assert json.loads(ops("custody", "--provider", "google.signin").stdout)["data_received"] == ["Google subject", "verified email"]
    for v in _secrets():
        assert v not in out


def test_status_command_shows_full_entries():
    """Accepted behaviour: 'status' lists provider -> status; full details come from 'custody'."""
    st = json.loads(ops("status").stdout)
    assert isinstance(st["google.signin"], str), st["google.signin"]
    cu = json.loads(ops("custody", "--provider", "google.signin").stdout)
    assert "kill_switch" in cu, list(cu)


def test_enable_disable_reports_effective_status_and_restores():
    before = ops("status").stdout
    ks_before = json.loads(ops("custody", "--provider", "test.webhook").stdout)["kill_switch"]
    a = ["--provider", "test.webhook", "--operator", "tscheck", "--reason", "tscheck-ops"]
    try:
        for verb in ("enable", "disable"):
            o = ops(verb, *a).stdout
            eff = json.loads(ops("status").stdout)["test.webhook"]
            assert f"effective status: {eff}" in o, o
    finally:
        if not ks_before["emergency_off"]:
            ops("enable", *a)
    assert ops("status").stdout == before
    assert json.loads(ops("custody", "--provider", "test.webhook").stdout)["kill_switch"] == ks_before
