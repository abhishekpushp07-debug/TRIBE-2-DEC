"""Tribe 7 P1 (REQ-1..3, JRN-1): the provider registry."""
import dataclasses
import json
import subprocess
import sys
from pathlib import Path

import pytest

from modules.integrations import registry as r

REQUIRED = {"emergent.email": "planned", "emergent.push": "planned", "google.signin": "planned",
            "aws.s3": "blocked: needs owner account", "video": "planned", "live": "planned",
            "google.drive": "planned: drive.file only", "aitools.link": "planned", "test.webhook": "planned"}


def test_listing_has_every_provider_with_every_field():
    out = subprocess.run([sys.executable, "-m", "modules.integrations.registry"], capture_output=True, text=True,
                         cwd=Path(__file__).resolve().parents[3], check=True).stdout
    rows = {p["key"]: p for p in json.loads(out)}
    assert {k: v["status"] for k, v in rows.items()} == REQUIRED
    for p in rows.values():
        for f in ("purpose", "data_sent", "data_received", "scopes", "min_scopes", "region", "owner", "kill_switch", "custody"):
            assert f in p
        assert p["kill_switch"]
    assert rows["google.drive"]["scopes"] == ["https://www.googleapis.com/auth/drive.file"]
    assert rows["aitools.link"]["settings"] == {"destination_url": ""}
    assert [k for k, v in rows.items() if v["test_only"]] == ["test.webhook"]


def test_list_fields_are_tuples_not_strings():
    for p in r.PROVIDERS:
        for f in ("data_sent", "data_received", "scopes", "min_scopes", "credential_env", "stored_refs"):
            assert isinstance(getattr(p, f), tuple), (p.key, f)


def test_every_kill_switch_is_a_flag_that_defaults_off():
    from modules.platform_flags.registry import BY_KEY
    for p in r.PROVIDERS:
        assert BY_KEY[p.kill_switch].default is False


@pytest.mark.parametrize("change,msg", [
    ({"scopes": ("openid", "email", "drive")}, "outside the declared minimum"),
    ({"kill_switch": ""}, "no kill-switch flag"),
    ({"kill_switch": "integrations.nope"}, "no kill-switch flag"),
    ({"status": "live"}, "unknown status"),
    ({"status": "blocked", "status_note": ""}, "says why"),
])
def test_startup_refuses_a_bad_entry(change, msg):
    bad = dataclasses.replace(r.BY_KEY["google.signin"], **change)
    with pytest.raises(r.ProviderRegistryError, match=msg):
        r.validate(tuple(p for p in r.PROVIDERS if p.key != "google.signin") + (bad,))
    with pytest.raises(r.ProviderRegistryError, match="duplicate"):
        r.validate(r.PROVIDERS + (r.PROVIDERS[0],))
