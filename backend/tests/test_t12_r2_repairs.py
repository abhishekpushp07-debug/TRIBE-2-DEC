"""Tribe 12 R2 · the CLI's environment, hidden routes in the contract."""
import copy
import os
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.platform_api import contract  # noqa: E402
from modules.platform_config import environment as envmod  # noqa: E402

BACKEND = Path(__file__).resolve().parents[1]
LINK = "/api/v1/integrations/aitools-link"


# --------------------------------------------------------------------------------------------- item 1
def test_cli_environment_sources_in_order_process_env_wins(monkeypatch, tmp_path):
    (tmp_path / ".env").write_text('APP_URL="https://from-dotenv.preview.example.invalid"\n')
    conf = tmp_path / "sup.conf"
    conf.write_text('[program:backend]\nenvironment=APP_URL="https://from-supervisor.example.invalid",X="1"\n'
                    '[program:frontend]\nenvironment=APP_URL="https://wrong.preview.example.invalid"\n')
    monkeypatch.setattr(envmod, "BACKEND", tmp_path)
    monkeypatch.setattr(envmod, "SUPERVISOR_GLOB", (str(conf),))
    monkeypatch.setenv("APP_URL", "https://from-process.preview.example.invalid")
    assert envmod.resolve_for_cli() == ("preview", "process environment")
    monkeypatch.delenv("APP_URL")
    assert envmod.resolve_for_cli() == ("preview", "backend/.env")
    assert os.environ["APP_URL"] == "https://from-dotenv.preview.example.invalid"  # exported for later calls
    monkeypatch.delenv("APP_URL")
    (tmp_path / ".env").write_text("OTHER=1\n")
    assert envmod.resolve_for_cli() == ("production", "supervisor program:backend")  # the backend's own entry only
    monkeypatch.delenv("APP_URL")
    conf.write_text("[program:frontend]\nenvironment=APP_URL=\"https://x.preview.example.invalid\"\n")
    with pytest.raises(SystemExit, match="can't tell whether this is preview or production"):
        envmod.resolve_for_cli()


def test_cli_from_a_clean_shell_targets_preview():
    if envmod.classify(envmod._from_supervisor()) != "preview":
        pytest.skip("not the preview container")
    clean = {"PATH": os.path.dirname(sys.executable) + ":/usr/bin:/bin", "HOME": os.environ.get("HOME", "/root")}
    code = "from modules.platform_config.environment import resolve_for_cli as r; print(*r())"
    r = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=clean, capture_output=True, text=True, timeout=60,
                       check=False)
    assert r.returncode == 0 and r.stdout.split()[0] == "preview", r.stderr
    s = subprocess.run([sys.executable, "-m", "modules.platform_api.fence", "status"], cwd=BACKEND, env=clean,
                       capture_output=True, text=True, timeout=60, check=False)
    assert s.returncode == 0 and s.stdout.strip().startswith("{"), s.stderr


# --------------------------------------------------------------------------------------------- item 2
def test_declared_hidden_route_is_in_the_snapshot_not_the_served_schema():
    import server
    snap = contract.load(contract.SNAPSHOT)
    assert LINK in snap["x-hidden"]["paths"] and LINK not in snap["paths"]
    assert LINK not in server.app.openapi()["paths"]  # the public /api/openapi.json stays as it was
    ops = contract.operations(snap)
    assert ops[("GET", LINK)]["response"] == {"url": ("string", True)}
    mobile = contract.load(contract.CLIENT_FILES["mobile"])
    assert {"method": "GET", "path": LINK, "sends": [], "requires": ["url"]} in mobile["uses"]
    assert contract.client_findings(mobile, contract.last_released()[1]) == []
    assert snap == contract.served()


def test_parity_covers_hidden_routes():
    snap = contract.load(contract.SNAPSHOT)
    new = copy.deepcopy(snap)
    ref = new["x-hidden"]["paths"][LINK]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
    contract._deref(new["x-hidden"], ref)["properties"].pop("url")
    new_hidden_only = {"paths": new["x-hidden"]["paths"], "components": new["x-hidden"]["components"]}
    assert contract._deref(new_hidden_only, ref).get("properties") == {}
    found = contract.diff(snap, new)
    assert {(f["kind"], f.get("field")) for f in found} == {("removed_field", "url")}
    gone = copy.deepcopy(snap)
    gone["x-hidden"]["paths"].pop(LINK)
    assert [f["kind"] for f in contract.diff(snap, gone)] == ["removed_path"]
    use = {"client": "t", "uses": [{"method": "GET", "path": LINK, "requires": ["url", "expires"]}]}
    assert [(f["kind"], f["field"]) for f in contract.client_findings(use, contract.last_released()[1])] == [
        ("missing_response_field", "expires")]
