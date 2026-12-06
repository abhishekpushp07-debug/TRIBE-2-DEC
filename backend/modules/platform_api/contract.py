"""CS-161 · contract snapshot and parity (Tribe 12, REQ-6-8, D-43).

  python -m modules.platform_api.contract check      # served vs snapshot, and every client file vs the N-1 contract
  python -m modules.platform_api.contract snapshot   # rewrite docs/contracts/openapi.json (additive changes only)

- **Snapshot:** `docs/contracts/openapi.json` is the served OpenAPI (`server.app.openapi()`), recorded in each manifest.
- **Breaking** (REQ-7): `removed_path`, `removed_method`, `removed_field`, `changed_type`,
  `new_required_request_field`, `response_field_made_required`. A response field that is no longer always sent also
  counts as `removed_field`, because a client relying on it breaks. Anything else is additive.
- **Clients** (REQ-8): each client lists what it uses. That is a method and path, the request fields it `sends`, and
  the response fields it `requires`. These are checked against the last Released candidate's contract (the N-1
  server). A required field must be one the N-1 server always sends.
- **Hidden routes** (Tribe 12 R2): hidden routes a client declares are kept in the snapshot under `x-hidden`, with
  their shapes. They are compared like the rest and are never in the served `/api/openapi.json`.
- **Scope:** fields are compared on request bodies, parameters and success (2xx) responses. Error bodies are the one
  canonical problem shape (REQ-9).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
SNAPSHOT = REPO / "docs" / "contracts" / "openapi.json"
RELEASED_DIR = REPO / "docs" / "contracts" / "released"
RELEASE_DIR = REPO / "docs" / "evidence" / "release"
CLIENT_FILES = {"mobile": REPO / "mobile" / "src" / "contract" / "api-use.json",
                "web": REPO / "docs" / "contracts" / "web-use.json"}
METHODS = ("get", "put", "post", "patch", "delete")
KINDS = ("removed_path", "removed_method", "removed_field", "changed_type", "new_required_request_field",
         "response_field_made_required")


def declared_ops(clients: dict | None = None) -> set[tuple[str, str]]:
    return {(u["method"].upper(), u["path"]) for p in (clients or CLIENT_FILES).values() for u in load(p)["uses"]}


def hidden_section(app, declared: set[tuple[str, str]]) -> dict:
    """Tribe 12 R2: the hidden (`include_in_schema=False`) routes a client declares, with their shapes. They go in the
    snapshot under `x-hidden`, never in the served /api/openapi.json."""
    from fastapi.openapi.utils import get_openapi  # noqa: PLC0415
    from fastapi.routing import APIRoute  # noqa: PLC0415

    from .problems import patch_openapi  # noqa: PLC0415
    routes = [r for r in app.routes if isinstance(r, APIRoute) and not r.include_in_schema
              and any((m, r.path) in declared for m in r.methods)]
    for r in routes:
        r.include_in_schema = True
    try:
        spec = patch_openapi(get_openapi(title="hidden", version="0", routes=routes))
    finally:
        for r in routes:
            r.include_in_schema = False
    return json.loads(json.dumps({"paths": spec.get("paths", {}), "components": spec.get("components", {})}))


def served(clients: dict | None = None) -> dict:
    """The contract as served: the public OpenAPI plus `x-hidden` (declared hidden routes)."""
    import server  # noqa: PLC0415 - the real app, as served
    spec = json.loads(json.dumps(server.app.openapi()))
    hidden = hidden_section(server.app, declared_ops(clients))
    if hidden["paths"]:
        spec["x-hidden"] = hidden
    return spec


def _merged(spec: dict) -> dict:
    h = spec.get("x-hidden")
    if not h:
        return spec
    schemas = {**spec.get("components", {}).get("schemas", {}), **h.get("components", {}).get("schemas", {})}
    return {"paths": {**spec.get("paths", {}), **h.get("paths", {})}, "components": {"schemas": schemas}}


def load(path: Path) -> dict:
    return json.loads(Path(path).read_text())


def _deref(spec: dict, s: dict, depth: int = 0) -> dict:
    while isinstance(s, dict) and "$ref" in s and depth < 20:
        name = s["$ref"].rsplit("/", 1)[-1]
        s, depth = spec.get("components", {}).get("schemas", {}).get(name, {}), depth + 1
    if isinstance(s, dict) and "allOf" in s:
        merged: dict = {"type": "object", "properties": {}, "required": []}
        for part in s["allOf"]:
            p = _deref(spec, part, depth + 1)
            merged["properties"].update(p.get("properties", {}))
            merged["required"] += p.get("required", [])
            if "type" in p and p["type"] != "object":
                return p
        return merged
    return s if isinstance(s, dict) else {}


def _type(spec: dict, s: dict) -> str:
    s = _deref(spec, s)
    for k in ("anyOf", "oneOf"):
        if k in s:
            return "|".join(sorted({_type(spec, x) for x in s[k]}))
    t = s.get("type") or ("object" if "properties" in s else "any")
    if t == "array":
        return f"array<{_type(spec, s.get('items', {}))}>"
    return t


def _fields(spec: dict, s: dict, prefix: str = "", depth: int = 0) -> dict[str, tuple[str, bool]]:
    """{dotted field: (type, required)} for an object schema, nested objects and arrays of objects included."""
    s = _deref(spec, s)
    for k in ("anyOf", "oneOf"):  # Optional[Model]: the non-null branch's fields
        if k in s:
            objs = [x for x in s[k] if _deref(spec, x).get("properties")]
            s = _deref(spec, objs[0]) if objs else s
    out: dict[str, tuple[str, bool]] = {}
    if depth > 8:
        return out
    req = set(s.get("required", []))
    for name, sub in s.get("properties", {}).items():
        key = f"{prefix}{name}"
        out[key] = (_type(spec, sub), name in req)
        d = _deref(spec, sub)
        if d.get("type") == "array":
            d, key = _deref(spec, d.get("items", {})), key + "[]"
        if d.get("properties") or any(k in d for k in ("anyOf", "oneOf", "allOf")):
            out.update(_fields(spec, d, key + ".", depth + 1))
    return out


def operations(spec: dict) -> dict[tuple[str, str], dict]:
    """(METHOD, path) -> {"request": fields, "response": fields}. Parameters are request fields `param:<in>.<name>`."""
    ops, spec = {}, _merged(spec)  # public and x-hidden operations alike
    for path, item in spec.get("paths", {}).items():
        for m in METHODS:
            op = item.get(m)
            if op is None:
                continue
            req: dict[str, tuple[str, bool]] = {}
            for p in op.get("parameters", []) + item.get("parameters", []):
                p = _deref(spec, p)
                req[f"param:{p.get('in')}.{p.get('name')}"] = (_type(spec, p.get("schema", {})), bool(p.get("required")))
            body = op.get("requestBody", {})
            schema = body.get("content", {}).get("application/json", {}).get("schema")
            if schema is not None:
                fields = _fields(spec, schema)
                if not body.get("required"):
                    fields = {k: (t, False) for k, (t, _) in fields.items()}
                req.update(fields)
            resp: dict[str, tuple[str, bool]] = {}
            for code, r in sorted(op.get("responses", {}).items()):
                if str(code).startswith("2"):
                    schema = _deref(spec, r).get("content", {}).get("application/json", {}).get("schema")
                    if schema is not None:
                        resp = _fields(spec, schema)
                    break
            ops[(m.upper(), path)] = {"request": req, "response": resp}
    return ops


def diff(old: dict, new: dict) -> list[dict]:
    """Every non-additive change from `old` to `new`, each named by kind, operation and field."""
    a, b, out = operations(old), operations(new), []
    old_paths, new_paths = {p for _, p in a}, {p for _, p in b}
    for p in sorted(old_paths - new_paths):
        out.append({"kind": "removed_path", "path": p})
    for (m, p) in sorted(a):
        if p in new_paths and (m, p) not in b:
            out.append({"kind": "removed_method", "method": m, "path": p})
    for key in sorted(set(a) & set(b)):
        m, p = key
        for side in ("request", "response"):
            fa, fb = a[key][side], b[key][side]
            for f, (t, r) in sorted(fa.items()):
                if f not in fb:
                    out.append({"kind": "removed_field", "method": m, "path": p, "side": side, "field": f})
                    continue
                t2, r2 = fb[f]
                if t2 != t:
                    out.append({"kind": "changed_type", "method": m, "path": p, "side": side, "field": f,
                                "old": t, "new": t2})
                if side == "request" and r2 and not r:
                    out.append({"kind": "new_required_request_field", "method": m, "path": p, "field": f})
                if side == "response" and r2 and not r:
                    out.append({"kind": "response_field_made_required", "method": m, "path": p, "field": f})
                if side == "response" and r and not r2:
                    out.append({"kind": "removed_field", "method": m, "path": p, "side": side, "field": f,
                                "note": "no longer always sent"})
            for f, (_t, r) in sorted(fb.items()):
                if side == "request" and f not in fa and r:
                    out.append({"kind": "new_required_request_field", "method": m, "path": p, "field": f})
    return out


def client_findings(use: dict, n1: dict) -> list[dict]:
    """What a client's declared use needs that the N-1 server doesn't have or doesn't always send."""
    ops, out = operations(n1), []
    for u in use["uses"]:
        key, op = (u["method"].upper(), u["path"]), ops.get((u["method"].upper(), u["path"]))
        where = {"client": use["client"], "method": key[0], "path": key[1]}
        if op is None:
            out.append({"kind": "missing_operation", **where})
            continue
        out += [{"kind": "unknown_request_field", "field": f, **where} for f in u.get("sends", []) if f not in op["request"]]
        for f in u.get("requires", []):
            if f not in op["response"]:
                out.append({"kind": "missing_response_field", "field": f, **where})
            elif not op["response"][f][1]:
                out.append({"kind": "response_field_not_always_sent", "field": f, **where})
    return out


def last_released(release_dir: Path = RELEASE_DIR, released_dir: Path = RELEASED_DIR) -> tuple[str, dict]:
    """The newest candidate whose close-out says Released, and its contract: the manifest's snapshot copy, or for
    candidates cut before Tribe 12, the snapshot generated from that candidate's own commit."""
    best = None
    for m in sorted(Path(release_dir).glob("*/manifest.json")):
        outs = [load(c) for c in m.parent.glob("closeout-*.json")]
        if any(o.get("status") == "Released" for o in outs):
            man = load(m)
            if best is None or man["created_utc"] > best[1]["created_utc"]:
                best = (m.parent.name, man)
    if best is None:
        raise RuntimeError("no Released candidate")
    cid, man = best
    copy = Path(released_dir) / f"{cid}.openapi.json"
    if not copy.exists():
        raise RuntimeError(f"no contract for the last Released candidate {cid}: expected {copy}")
    return cid, load(copy)


def gate(current: dict | None = None, snapshot: dict | None = None, clients: dict | None = None) -> list[dict]:
    """All findings that refuse a candidate: breaking drift from the snapshot, and client needs the N-1 lacks."""
    current = served() if current is None else current
    snapshot = load(SNAPSHOT) if snapshot is None else snapshot
    findings = diff(snapshot, current)
    _cid, n1 = last_released()
    for path in (clients or CLIENT_FILES).values():
        findings += client_findings(load(path), n1)
    from modules.platform_contracts import gate as events_gate  # noqa: PLC0415 - T15 P1: the event contract gate
    findings += [{"kind": "event_contract", **f} for f in events_gate.findings()]
    return findings


def main(argv=None) -> int:
    cmd = (argv or sys.argv[1:] or ["check"])[0]
    if cmd == "snapshot":
        breaking = diff(load(SNAPSHOT), served()) if SNAPSHOT.exists() else []
        if breaking:
            print(json.dumps(breaking, indent=1), file=sys.stderr)
            print("refused: the served contract breaks the snapshot", file=sys.stderr)
            return 2
        SNAPSHOT.parent.mkdir(parents=True, exist_ok=True)
        SNAPSHOT.write_text(json.dumps(served(), indent=1, sort_keys=True) + "\n")
        print(SNAPSHOT)
        return 0
    findings = gate()
    from modules.platform_contracts import gate as events_gate  # noqa: PLC0415
    print(json.dumps({"findings": findings, "ok": not findings, "events": events_gate.report()}, indent=1,
                     default=str))
    return 0 if not findings else 1


if __name__ == "__main__":
    sys.exit(main())
