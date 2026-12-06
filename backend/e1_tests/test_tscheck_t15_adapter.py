"""JRN-37: v0 identity events adapt to v1; fixtures byte for byte; gate fails on bad adapters."""
import bson
from bson import json_util
from pathlib import Path

import t15b  # noqa: F401  (sys.path / env)
from modules.platform_contracts import adapters, gate, registry
from modules.platform_contracts.adapters import Adapter

T = t15b.T
FIX = Path("/app/backend/tests/fixtures/adapters/identity_v0.json")


def test_v0_adapts_seq_to_rev_drops_origin():
    from datetime import datetime
    from modules.platform_events.producer import event_id
    ev = {"v": 0, "event_id": event_id(), "type": T, "entity_id": "acc_" + event_id()[4:],
          "seq": 9, "at": datetime(2026, 2, 2), "origin": "lock by support"}
    got, cls, diag = adapters.adapt(ev)
    assert diag is None and got["v"] == 1 and got["rev"] == 9 and "seq" not in got and "origin" not in got
    assert cls == "restricted" and registry.validate(got) == []


def test_fixtures_byte_for_byte():
    cases = json_util.loads(FIX.read_text())["cases"]
    assert len(cases) >= 1
    for c in cases:
        got, cls, diag = adapters.adapt(c["input"])
        assert diag is None and bson.encode(got) == bson.encode(c["expected"])
        assert cls == c["expected_data_class"]


def test_gate_codes_for_bad_adapters():
    assert gate.adapter_findings() == []
    good = adapters.ADAPTERS[(T, 0)]
    missing = {k: v for k, v in adapters.ADAPTERS.items() if k != (T, 0)}
    invalid = {**adapters.ADAPTERS, (T, 0): Adapter(T, 0, 1, lambda e: {"type": T, "v": 1}, good.sample)}
    n = [0]

    def drift(e):
        n[0] += 1
        return {**good.fn(e), "rev": e["seq"] + n[0]}
    nondet = {**adapters.ADAPTERS, (T, 0): Adapter(T, 0, 1, drift, good.sample)}
    got = {k: {f["code"] for f in gate.adapter_findings(adapters=a)}
           for k, a in (("m", missing), ("i", invalid), ("n", nondet))}
    assert "adapter_missing" in got["m"] and "adapter_invalid_output" in got["i"] and "adapter_nondeterministic" in got["n"], got
