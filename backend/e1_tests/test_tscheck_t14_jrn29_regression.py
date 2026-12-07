"""T14 JRN-29: regression anchors for Tribe 14. Identity operations served now equal the T13-C1 (73cf6b2) contract
snapshot, the served spec equals the snapshot minus x-hidden, and routes_digest is unchanged. (Contract 0 findings,
the read-only harness and JRN-1..10 are the T13 suite files, run in the same full pass.)"""
import json
import subprocess

import httpx

from modules.platform_evidence.history import HISTORY_BASE

from test_tscheck_t13_jrn10_regression import DIGEST, IDENT

API = "http://localhost:8001/api"


def _ops(spec):
    out = {}
    for p, item in spec["paths"].items():
        if any(p.endswith(s) or s + "/" in p for s in IDENT):
            out[p] = item
    return out


def test_identity_shapes_equal_t13_c1_and_digest():
    served = httpx.get(f"{API}/openapi.json", timeout=20).json()
    old = json.loads(subprocess.run(["git", "show", f"{HISTORY_BASE}:docs/contracts/openapi.json"], cwd="/app",
                                    capture_output=True, text=True, check=True).stdout)
    assert _ops(served) and _ops(served) == _ops(old), sorted(set(_ops(served)) ^ set(_ops(old)))
    refs = {k: v for k, v in served.get("components", {}).get("schemas", {}).items()}
    old_refs = old.get("components", {}).get("schemas", {})
    used = {r.split("/")[-1] for r in json.dumps(_ops(served)).split('"$ref": "')[1:] for r in [r.split('"')[0]]}
    assert {k: refs.get(k) for k in used} == {k: old_refs.get(k) for k in used}, "identity schemas changed"
    snap = json.load(open("/app/docs/contracts/openapi.json"))
    snap.pop("x-hidden", None)
    assert served == snap
    r = httpx.get(f"{API}/v1/release", timeout=20)
    assert r.status_code == 200 and r.json()["routes_digest"] == DIGEST, r.text[:200]
    print("JRN-29 identity paths", len(_ops(served)), "schemas", len(used))
