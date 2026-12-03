"""Old-new API compatibility (Tribe 6 P3, CS-201, REQ-9).

  python -m modules.platform_release.contract record --id ID --target URL
  python -m modules.platform_release.contract check --against ID --target URL [--out FILE]

`record` replays CASES against a target and stores each response's status and JSON shape in
`docs/evidence/release/<ID>/contract.json`. Only the shape is stored, never values or hosts. `check` replays the same
requests against a target and compares them with the stored shapes. Each of these fails the check, with the field
named:
- a removed field;
- a changed type;
- a value that became null;
- a changed status;
- a 2xx that became 4xx (a newly required input).
New fields and new enum values pass. A null in the old shape carries no type, so it accepts anything. An empty array
(on either side) cannot show its element shape, so it is listed under `unverified` rather than passed silently.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import httpx

from .common import RELEASE_DIR, utc_iso

V1 = {"x-tribe-app-version": "1.0.0"}
CASES: tuple[dict, ...] = (
    {"name": "root", "method": "GET", "path": "/api/"},
    {"name": "status_list", "method": "GET", "path": "/api/status"},
    {"name": "flags", "method": "GET", "path": "/api/v1/flags", "headers": V1, "json_fields": ["payload"]},
    {"name": "flags_old_client", "method": "GET", "path": "/api/v1/flags", "headers": {"x-tribe-app-version": "0.9.0"},
     "json_fields": ["payload"]},
    {"name": "guarded_off", "method": "GET", "path": "/api/v1/flags/test/guarded", "headers": V1},
    {"name": "safety", "method": "GET", "path": "/api/v1/flags/test/safety"},
    {"name": "release", "method": "GET", "path": "/api/v1/release"},
)


def shape(v):
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "boolean"
    if isinstance(v, (int, float)):
        return "number"
    if isinstance(v, str):
        return "string"
    if isinstance(v, list):
        elems = [shape(x) for x in v]
        return {"array": elems[0] if elems and all(e == elems[0] for e in elems) else ("any" if not elems else "mixed")}
    return {"object": {k: shape(x) for k, x in v.items()}}


def response_shape(case: dict, r: httpx.Response) -> dict:
    try:
        body = r.json()
    except ValueError:
        return {"status": r.status_code, "shape": "non-json"}
    s = shape(body)
    for f in case.get("json_fields", ()):
        if isinstance(body, dict) and isinstance(body.get(f), str):
            try:
                s["object"][f] = {"json": shape(json.loads(body[f]))}
            except ValueError:
                pass
    return {"status": r.status_code, "shape": s}


def compare(old, new, path: str, unverified: list | None = None) -> list[str]:
    """Problems for old -> new. Shapes that carry no type (null, or an empty array's "any") are not failures; they
    are added to `unverified`, so a check that could not see a field says so instead of passing silently."""
    if old == "null" or old == "any" or new == "any":
        if unverified is not None and (old == "any" or new == "any"):
            unverified.append(f"{path}: empty array, element shape not verifiable")
        return []
    if new == "null" and old != "null":
        return [f"{path}: became null (was {old if isinstance(old, str) else next(iter(old))})"]
    if isinstance(old, str) or isinstance(new, str):
        return [] if old == new else [f"{path}: type changed {_t(old)} -> {_t(new)}"]
    (ok, ov), (nk, nv) = next(iter(old.items())), next(iter(new.items()))
    if ok != nk:
        return [f"{path}: type changed {ok} -> {nk}"]
    if ok == "object":
        out = []
        for k, sub in ov.items():
            if k not in nv:
                out.append(f"{path}.{k}: removed field")
            else:
                out += compare(sub, nv[k], f"{path}.{k}", unverified)
        return out
    return compare(ov, nv, f"{path}[]" if ok == "array" else f"{path}<{ok}>", unverified)


def _t(s):
    return s if isinstance(s, str) else next(iter(s))


def replay(target: str, cases=CASES, client: httpx.Client | None = None) -> dict:
    c = client or httpx.Client(base_url=target.rstrip("/"), timeout=15)
    out = {}
    for case in cases:
        r = c.request(case["method"], case["path"], headers=case.get("headers"))
        out[case["name"]] = {"request": {k: case[k] for k in ("method", "path") if k in case} |
                             {"headers": case.get("headers") or {}}, **response_shape(case, r)}
    return out


def check(recorded: dict, current: dict, unverified: list | None = None) -> list[str]:
    problems = []
    for name, old in recorded["cases"].items():
        new = current.get(name)
        if new is None:
            problems.append(f"{name}: case not replayed")
            continue
        if 200 <= old["status"] < 300 and 400 <= new["status"] < 500:
            problems.append(f"{name}: {old['status']} -> {new['status']} (newly required input or removed route)")
            continue
        if old["status"] != new["status"]:
            problems.append(f"{name}: status changed {old['status']} -> {new['status']}")
            continue
        problems += compare(old["shape"], new["shape"], name, unverified)
    return problems


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("record")
    r.add_argument("--id", required=True)
    c = sub.add_parser("check")
    c.add_argument("--against", required=True)
    c.add_argument("--out", type=Path)
    for p in (r, c):
        p.add_argument("--target", required=True)
        p.add_argument("--root", type=Path, default=RELEASE_DIR)
    a = ap.parse_args(argv)
    if a.cmd == "record":
        d = a.root / a.id
        p = d / "contract.json"
        if not (d / "manifest.json").exists() or p.exists():
            print("refused: needs an existing candidate without a recorded contract", file=sys.stderr)
            return 2
        p.write_text(json.dumps({"candidate": a.id, "recorded_utc": utc_iso(), "cases": replay(a.target)},
                                indent=1, sort_keys=True) + "\n")
        print(p)
        return 0
    recorded = json.loads((a.root / a.against / "contract.json").read_text())
    unverified: list[str] = []
    problems = check(recorded, replay(a.target), unverified)
    res = {"against": a.against, "checked_utc": utc_iso(), "cases": len(recorded["cases"]), "problems": problems,
           "unverified": unverified, "result": "pass" if not problems else "fail"}
    if a.out:
        a.out.write_text(json.dumps(res, indent=1) + "\n")
    print(json.dumps(res, indent=1))
    return 0 if not problems else 1


if __name__ == "__main__":
    sys.exit(main())
