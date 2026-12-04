"""JRN-30 + JRN-32: the CI event contract gate."""
import dataclasses
import json
import subprocess

from t15a import PY, CWD
from modules.platform_contracts import gate, registry as R

TYPES = ("identity.method_added", "identity.method_removed", "identity.account_locked", "identity.account_unlocked")


def _fixture():
    reg = dict(R.REGISTRY)
    code = gate._code()
    return reg, {k: (dict(v) if isinstance(v, dict) else v) for k, v in code.items()}, gate.describe(reg)


def codes(fs):
    return {f["code"] for f in fs}


def test_current_tree_zero_findings_and_report():
    from modules.platform_api import contract
    assert contract.gate() == []
    r = subprocess.run([PY, "-m", "modules.platform_api.contract", "check"], cwd=CWD, capture_output=True,
                       text=True, timeout=180)
    assert r.returncode == 0, r.stderr[-400:]
    out = json.loads(r.stdout)
    assert out["findings"] == [] and out["ok"] is True
    ev = out["events"]
    assert set(TYPES) <= set(ev)
    for t in TYPES:
        e = ev[t]
        assert e["version"] >= 1 and e["producer"] == "identity" and e["data_class"] == "ids_only"
        assert e["ordering"] == ["entity_id", "rev"] and e["retention_days"] > 0 and e["fields"]
        assert e["max_size_bytes"] <= 512 and e["size_limit_bytes"] == 512
        assert e["consumers"] and e["consumer_count"] >= 1


def test_baseline_fixture_clean():
    reg, code, snap = _fixture()
    assert gate.findings(reg, code, snap) == []


def test_unregistered_type():
    reg, code, snap = _fixture()
    code["types"] = (*code["types"], "identity.tscheck_unknown")
    assert "unregistered_type" in codes(gate.findings(reg, code, snap))


def test_unregistered_field():
    reg, code, snap = _fixture()
    code["keys"] = (*code["keys"], "tscheck_extra")
    fs = gate.findings(reg, code, snap)
    assert any(f["code"] == "unregistered_field" and f.get("detail") == "tscheck_extra" for f in fs)


def test_oversize():
    reg, code, snap = _fixture()
    t = TYPES[0]
    reg[t] = dataclasses.replace(reg[t], fields=(*reg[t].fields, R.Field("blob_id", "entity_id", 600, False)))
    fs = gate.findings(reg, code, snap)
    assert any(f["code"] == "oversize" and f["event_type"] == t for f in fs)


def test_consumer_compatibility_break():
    reg, code, snap = _fixture()
    code["accepts"] = {**code["accepts"], "security_notice": (2,)}
    fs = gate.findings(reg, code, snap)
    assert any(f["code"] == "consumer_incompatible" for f in fs)
