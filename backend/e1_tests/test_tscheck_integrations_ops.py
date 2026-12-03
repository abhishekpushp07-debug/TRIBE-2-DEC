import json
import subprocess

import httpx

from conftest import API

PY = "/root/.venv/bin/python"


def ops(*a):
    return subprocess.run([PY, "-m", "modules.integrations.ops", *a], cwd="/app/backend",
                          capture_output=True, text=True, timeout=60)


def test_status_lists_separate_providers_and_toggle_reports_stored():
    st = json.loads(ops("status").stdout)
    assert isinstance(st, dict) and len(st) >= 8 and "aitools.link" in st and "emergent.email" in st
    d = ops("disable", "--provider", "test.webhook", "--operator", "tscheck", "--reason", "tscheck-ops")
    assert "disabled" in d.stdout
    assert json.loads(ops("status").stdout)["test.webhook"] == "disabled"
    e = ops("enable", "--provider", "test.webhook", "--operator", "tscheck", "--reason", "tscheck-ops")
    after = json.loads(ops("status").stdout)["test.webhook"]
    assert f"effective status: {after}" in e.stdout, e.stdout


def test_integrations_status_route_absent():
    assert httpx.get(f"{API}/integrations/status").status_code == 404
