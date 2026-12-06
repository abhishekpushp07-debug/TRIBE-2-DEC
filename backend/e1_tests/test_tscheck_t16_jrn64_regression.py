"""T16 JRN-64: served spec == snapshot minus x-hidden and holds the 5 storage routes; digest 89f56c..0ac4 and
640c16..7fed without storage routes (gates, harness, identity shapes covered by the t13/t14/t15 regression files)."""
import json

import httpx

from test_tscheck_t13_jrn10_regression import BASE_DIGEST, DIGEST, STORAGE_ROUTES, digest_without_storage

API = "http://localhost:8001/api"


def test_spec_has_storage_routes_and_digests():
    served = httpx.get(f"{API}/openapi.json", timeout=20).json()
    snap = json.load(open("/app/docs/contracts/openapi.json"))
    snap.pop("x-hidden", None)
    assert served == snap
    ops = {f"{m.upper()} {p}" for p, d in served["paths"].items() for m in d}
    assert set(STORAGE_ROUTES) <= ops
    assert httpx.get(f"{API}/v1/release", timeout=20).json()["routes_digest"] == DIGEST
    assert DIGEST.endswith("10af2") and BASE_DIGEST.endswith("7fed")  # T21 P1: + the lift route; T20 P2a2-2: + appeal read and decide; T20 P2a2-1: + notices and appeals; T20 P1: + the evidence route; T19 P3a-2: the action route (3332); T19 P3a-1: 6 staff routes (e50a); T19 P1a: 2 report routes (1511); T18 P3a: 4 deletion routes (4e28); P2: mutes (4316); P1: blocks (3624); T17-C1: 8b42
    assert digest_without_storage()[0] == BASE_DIGEST
