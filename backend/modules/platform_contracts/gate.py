"""The CI contract gate for events (Tribe 15 P1, CS-217; REQ-34..REQ-36, REQ-38; Q-1, Q-2).

It runs inside `platform_api.contract.gate()`, so the same `python -m modules.platform_api.contract check` and the
release gate (the candidate cut refuses on any finding) run it. The `events` subcommand prints the per-type report.

    python -m modules.platform_contracts.gate [report|snapshot]

Findings, each named by `code`:
- `contract_incomplete`: an entry lacks a version, producer, data_class, ordering (`entity_id`, `rev`), retention or
  fields.
- `forbidden_field`: an `ids_only` event has a free-text field, or a field whose name suggests personal data
  (REQ-35).
- `oversize`: the worst case over every field's maximum is above 512 bytes (REQ-38).
- `unregistered_type`, `unregistered_field`: the code emits a type or key that is not registered (REQ-36). The code is
  read from `producer.TYPES` and `producer.EVENT_KEYS`, which `with_event` enforces.
- `consumer_unregistered`, `consumer_incompatible`: a subscription (`relay.SUBSCRIPTIONS`) names a type without
  that consumer in its entry, or the current version is not one the consumer's code accepts (`consumer.ACCEPTS`).
- `removed_type`, `removed_field`, `field_type_changed`, `version_downgrade`, `data_class_broadened`: the registry
  breaks the released snapshot `docs/contracts/events.json`, which old consumers and replays still rely on.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from .registry import (DATA_CLASSES, ID_SAFE_TYPES, MAX_EVENT_BYTES, ORDERING, REGISTRY, FORBIDDEN_NAME,
                       EventContract, worst_case_bytes)

REPO = Path(__file__).resolve().parents[3]
SNAPSHOT = REPO / "docs" / "contracts" / "events.json"
from .registry import _BREADTH  # noqa: E402


def _code():
    """What the code emits and consumes (read at call time, so tests can pass their own)."""
    from modules.platform_events import consumer, producer, relay, safety_triage, security_state  # noqa: PLC0415
    return {"types": tuple(producer.TYPES), "keys": tuple(producer.EVENT_KEYS),
            "subscriptions": {k: tuple(v) for k, v in relay.SUBSCRIPTIONS.items()},
            "accepts": {consumer.CONSUMER: tuple(consumer.ACCEPTS),
                        security_state.CONSUMER: tuple(security_state.ACCEPTS),
                        safety_triage.CONSUMER: tuple(safety_triage.ACCEPTS)}}


def describe(registry: dict[str, EventContract] | None = None) -> dict:
    """The registry as plain data: the snapshot format and the report."""
    reg = REGISTRY if registry is None else registry
    return {t: {"version": c.version, "producer": c.producer, "data_class": c.data_class,
                "ordering": list(c.ordering), "retention_days": c.retention_days,
                "fields": {f.name: {"type": f.type, "max_bytes": f.max_bytes, "required": f.required}
                           for f in c.fields},
                "consumers": {k: list(v) for k, v in c.consumers.items()},
                "old_versions": list(c.old_versions)}
            for t, c in sorted(reg.items())}


def report(registry: dict[str, EventContract] | None = None) -> dict:
    """REQ-38: per type, its metadata, worst-case size and consumer count."""
    reg = REGISTRY if registry is None else registry
    out = describe(reg)
    for t, c in reg.items():
        out[t]["max_size_bytes"] = worst_case_bytes(c)
        out[t]["size_limit_bytes"] = MAX_EVENT_BYTES
        out[t]["consumer_count"] = len(c.consumers)
    return out


def _f(code: str, type_: str, detail: str = "") -> dict:
    return {"code": code, "event_type": type_, **({"detail": detail} if detail else {})}


def findings(registry: dict[str, EventContract] | None = None, code: dict | None = None,
             snapshot: dict | None = None) -> list[dict]:
    real_tree = registry is None and code is None
    reg = REGISTRY if registry is None else registry
    code = _code() if code is None else code
    if snapshot is None:
        snapshot = json.loads(SNAPSHOT.read_text()) if SNAPSHOT.exists() else {}
    out: list[dict] = []
    for t, c in sorted(reg.items()):
        missing = [k for k, ok in (("version", isinstance(c.version, int) and c.version >= 1),
                                   ("producer", bool(c.producer)), ("data_class", c.data_class in DATA_CLASSES),
                                   ("ordering", tuple(c.ordering) == ORDERING),
                                   ("retention", isinstance(c.retention_days, int) and c.retention_days > 0),
                                   ("fields", bool(c.fields))) if not ok]
        if missing:
            out.append(_f("contract_incomplete", t, ",".join(missing)))
        names = {f.name for f in c.fields}
        if not set(ORDERING) <= names:
            out.append(_f("contract_incomplete", t, "ordering_fields"))
        if c.data_class == "ids_only":
            for f in c.fields:
                if f.type not in ID_SAFE_TYPES or FORBIDDEN_NAME.search(f.name):
                    out.append(_f("forbidden_field", t, f.name))
        size = worst_case_bytes(c)
        if size > MAX_EVENT_BYTES:
            out.append(_f("oversize", t, f"{size}>{MAX_EVENT_BYTES}"))
    for t in code["types"]:
        if t not in reg:
            out.append(_f("unregistered_type", t))
            continue
        for k in code["keys"]:
            if k not in reg[t].field_map():
                out.append(_f("unregistered_field", t, k))
    for consumer, types in sorted(code["subscriptions"].items()):
        accepts = code["accepts"].get(consumer, (1,))
        for t in types:
            c = reg.get(t)
            if c is None:
                out.append(_f("unregistered_type", t, f"subscribed by {consumer}"))
            elif consumer not in c.consumers:
                out.append(_f("consumer_unregistered", t, consumer))
            elif c.version not in c.consumers[consumer] or c.version not in accepts:
                out.append(_f("consumer_incompatible", t, f"{consumer} accepts {list(accepts)}, v{c.version}"))
    out += adapter_findings(reg)
    if real_tree:  # REQ-47: the direct-access gate runs on the real tree
        from . import lineage  # noqa: PLC0415
        out += [{"code": f["code"], "event_type": None, "detail": ",".join(f["files"])}
                for f in lineage.direct_access() + lineage.stale_allowlist()]
    now = describe(reg)
    for t, old in sorted(snapshot.items()):
        new = now.get(t)
        if new is None:
            out.append(_f("removed_type", t))
            continue
        if new["version"] < old["version"]:
            out.append(_f("version_downgrade", t))
        from .versions import recorded_retirements  # noqa: PLC0415 - T15 P6 (REQ-52..54)
        retired = {(e["type"], e["version"]) for e in recorded_retirements()}
        for v in old.get("old_versions", []):
            if v not in new.get("old_versions", []) and (t, v) not in retired:
                out.append(_f("removed_without_retirement", t, f"v{v}"))
        if _BREADTH.get(new["data_class"], 0) > _BREADTH.get(old["data_class"], 0):
            out.append(_f("data_class_broadened", t, f"{old['data_class']}->{new['data_class']}"))
        for name, spec in old["fields"].items():
            if name not in new["fields"]:
                out.append(_f("removed_field", t, name))
            elif new["fields"][name]["type"] != spec["type"]:
                out.append(_f("field_type_changed", t, name))
    return out


def adapter_findings(registry: dict | None = None, adapters: dict | None = None) -> list[dict]:
    """T15 P3: every registered old version has an adapter path to the current version; each adapter's output on its
    canonical sample validates against the current contract, and is the same, byte for byte, on a second run."""
    import bson  # noqa: PLC0415

    from . import adapters as ad  # noqa: PLC0415
    from .registry import validate  # noqa: PLC0415
    reg = REGISTRY if registry is None else registry
    ads = ad.ADAPTERS if adapters is None else adapters
    out = []
    for t, c in sorted(reg.items()):
        for v in c.old_versions:
            step = ads.get((t, v))
            if step is None:
                out.append(_f("adapter_missing", t, f"v{v}->v{v + 1}"))
                continue
            got, _, diag = ad.adapt(step.sample(), ads, reg)
            if diag:
                out.append(_f("adapter_missing", t, diag.split(":", 2)[-1]))
            elif validate(got, reg):
                out.append(_f("adapter_invalid_output", t, ",".join(validate(got, reg))))
            elif bson.encode(got) != bson.encode(ad.adapt(step.sample(), ads, reg)[0]):
                out.append(_f("adapter_nondeterministic", t, f"v{v}"))
    return out


def main(argv=None) -> int:
    cmd = (argv or sys.argv[1:] or ["report"])[0]
    if cmd == "snapshot":
        bad = findings()
        if bad:
            print(json.dumps(bad, indent=1), file=sys.stderr)
            return 2
        SNAPSHOT.write_text(json.dumps(describe(), indent=1, sort_keys=True) + "\n")
        print(SNAPSHOT)
        return 0
    bad = findings()
    print(json.dumps({"findings": bad, "ok": not bad, "events": report()}, indent=1, sort_keys=True))
    return 0 if not bad else 1


if __name__ == "__main__":
    sys.exit(main())
