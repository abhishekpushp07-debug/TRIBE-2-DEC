"""JRN-40 + JRN-41: ops lineage for identity.account_locked; direct-access gate and stale allowlist."""
import json
import subprocess
import tempfile
from pathlib import Path

import t15b
from modules.platform_contracts import gate, lineage

T = t15b.T


def ln(*a):
    return subprocess.run([t15b.PY, "-m", "modules.platform_events.ops", "lineage", *a], cwd=t15b.CWD,
                          capture_output=True, text=True, timeout=60)


def test_lineage_type_json_and_text():
    r = ln("--type", T, "--json")
    assert r.returncode == 0, r.stderr[-300:]
    c = json.loads(r.stdout)
    e = c["event_types"][T]
    assert e["producer"] == "identity" and "v0->v1" in e["adapters"]
    assert set(e["consumers"]) >= {"security_notice", "security_state"}
    assert all(v["accepts"] for v in e["consumers"].values())
    assert "identity_accounts" in c["modules"]["identity"]["writes"]
    assert c["modules"]["platform_events"]["reads"]
    assert c["release"]["manifest_id"]
    t = ln("--type", T)
    assert t.returncode == 0 and "release manifest:" in t.stdout
    for s in (r.stdout, t.stdout):
        assert "@" not in s and "acc_" not in s and "evt_" not in s


def _tree(root: Path, peek: str):
    for m, src in {"identity": "def w(d):\n    d.identity_accounts.insert_one({})\n", "tscheckrep": peek}.items():
        (root / m).mkdir(parents=True)
        (root / m / "__init__.py").write_text("")
        (root / m / "peek.py").write_text(src)


def test_direct_access_fixture_fails_unless_allowlisted(monkeypatch):
    try:
        for i, peek in enumerate(["def r(d):\n    return d.identity_accounts.find_one({})\n",
                                  "C = 'identity_accounts'\ndef r(db):\n    return db[C].find_one({})\n"]):
            root = Path(tempfile.mkdtemp(prefix=f"tscheck-t15b-ln{i}-"))
            _tree(root, peek)
            monkeypatch.setattr(lineage, "MODULES", root)
            s = lineage.scan(fresh=True)
            codes = [f["code"] for f in lineage.direct_access(s, {})]
            assert "direct_access:tscheckrep->identity_accounts" in codes, codes
            ok = {"tscheckrep->identity_accounts": {"reason": "reviewed", "files": ["peek.py"]}}
            noreason = {"tscheckrep->identity_accounts": {"reason": "", "files": ["peek.py"]}}
            stale = {"tscheckrep->identity_accounts": {"reason": "reviewed", "files": ["gone.py"]}}
            assert lineage.direct_access(s, ok) == []
            assert lineage.direct_access(s, noreason)
            assert any(f["code"].startswith("allowlist_stale") for f in lineage.stale_allowlist(s, stale))
    finally:
        monkeypatch.undo()
        lineage.scan(fresh=True)


def test_real_tree_gate_green():
    lineage.scan(fresh=True)
    assert gate.findings() == []
    assert all(e["reason"].strip() and e["files"] for e in lineage.allowlist().values())
