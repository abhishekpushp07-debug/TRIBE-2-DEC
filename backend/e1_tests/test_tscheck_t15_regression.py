"""T15 JRN-48: both contract gates [], served spec == snapshot minus x-hidden, routes_digest unchanged, identity
shapes equal T14-C1 (288fa05). (Harness read-only and Tribe 13/14 journeys run in the same full pass.)"""
import json
import subprocess

import httpx

from modules.platform_evidence.history import HISTORY_BASE

import t13
from test_tscheck_t13_jrn10_regression import DIGEST
from test_tscheck_t14_jrn29_regression import _ops

API = "http://localhost:8001/api"


def test_both_gates_empty():
    r = subprocess.run([t13.PY, "-m", "modules.platform_api.contract", "check"], cwd=t13.CWD, capture_output=True,
                       text=True, timeout=120)
    assert r.returncode == 0 and json.loads(r.stdout)["findings"] == [], r.stdout[-300:]
    g = subprocess.run([t13.PY, "-m", "modules.platform_contracts.gate"], cwd=t13.CWD, capture_output=True,
                       text=True, timeout=120)
    assert g.returncode == 0 and json.loads(g.stdout)["findings"] == [], g.stdout[-300:]


def test_identity_shapes_equal_t14_c1_spec_and_digest():
    served = httpx.get(f"{API}/openapi.json", timeout=20).json()
    old = json.loads(subprocess.run(["git", "show", f"{HISTORY_BASE}:docs/contracts/openapi.json"], cwd="/app",
                                    capture_output=True, text=True, check=True).stdout)
    assert _ops(served) and _ops(served) == _ops(old)
    used = {r.split('"')[0].split("/")[-1] for r in json.dumps(_ops(served)).split('"$ref": "')[1:]}
    sch, old_sch = served["components"]["schemas"], old["components"]["schemas"]
    assert {k: sch.get(k) for k in used} == {k: old_sch.get(k) for k in used}
    snap = json.load(open("/app/docs/contracts/openapi.json"))
    snap.pop("x-hidden", None)
    assert served == snap
    r = httpx.get(f"{API}/v1/release", timeout=20)
    assert r.status_code == 200 and r.json()["routes_digest"] == DIGEST, r.text[:200]
