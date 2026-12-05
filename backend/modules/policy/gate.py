"""The policy gate (Tribe 17 P1, REQ-85; JRN-68): no module outside `modules/policy` may decide access by
audience itself. A static AST scan of every module under backend/modules (tests excluded), like the T15
direct-access gate (`platform_contracts.lineage`). Nothing reads data values.

    python -m modules.policy.gate          # prints {"findings": [...]}; exit 1 if any

Finding kinds:
- `audience_compare`: a comparison with an audience-named operand (`x.audience == "public"`,
  `doc["audiences"][f] in (...)`). Presence checks are not comparisons: `x is None`, `x is not None`, and a
  string key test such as `"audience" in body`.
- `audience_branch`: a condition (`if`, `while`, a conditional expression, `assert`, a comprehension `if`) that
  indexes or calls something audience-named, e.g. `if AUDIENCE[purpose](...)`.
- `lattice_internals`: importing `Level`, `level` or `LEVEL` from the policy package (ranking is policy-only).

Pre-existing uses that are not content audiences, or that a later pocket moves into the policy, are allowlisted
with a reason and an exact count in `docs/contracts/policy_allowlist.json`. A count above the allowance is a
finding, and so is an allowance that no longer matches (stale).
"""
from __future__ import annotations

import ast
import json
import re
import sys
from pathlib import Path

MODULES = Path(__file__).resolve().parents[1]
ALLOWLIST = MODULES.parents[1] / "docs" / "contracts" / "policy_allowlist.json"
AUD = re.compile(r"audience", re.I)
INTERNALS = {"Level", "level", "LEVEL"}


def _named(n) -> bool:
    if isinstance(n, ast.Name):
        return bool(AUD.search(n.id))
    if isinstance(n, ast.Attribute):
        return bool(AUD.search(n.attr))
    if isinstance(n, ast.Constant) and isinstance(n.value, str):
        return bool(AUD.search(n.value))
    return False


def _mentions(node) -> bool:
    return any(_named(n) for n in ast.walk(node))


def _presence(c: ast.Compare) -> bool:
    if all(isinstance(op, ast.Is | ast.IsNot) for op in c.ops) and all(
            isinstance(x, ast.Constant) and x.value is None for x in c.comparators):
        return True
    return (len(c.ops) == 1 and isinstance(c.ops[0], ast.In | ast.NotIn) and isinstance(c.left, ast.Constant)
            and isinstance(c.left.value, str))


def _indexes(node) -> bool:
    for n in ast.walk(node):
        if isinstance(n, ast.Subscript) and (_mentions(n.value) or _mentions(n.slice)):
            return True
        if isinstance(n, ast.Call) and (_mentions(n.func) or any(_mentions(a) for a in n.args)):
            return True
    return False


def scan_source(src: str) -> dict[str, int]:
    tree = ast.parse(src)
    out: dict[str, int] = {}

    def hit(kind):
        out[kind] = out.get(kind, 0) + 1
    for n in ast.walk(tree):
        if isinstance(n, ast.Compare) and not _presence(n) and any(_mentions(x) for x in (n.left, *n.comparators)):
            hit("audience_compare")
        tests = []
        if isinstance(n, ast.If | ast.While | ast.IfExp | ast.Assert):
            tests = [n.test]
        elif isinstance(n, ast.comprehension):
            tests = list(n.ifs)
        for t in tests:
            if _indexes(t):
                hit("audience_branch")
        if isinstance(n, ast.ImportFrom) and (n.module or "").startswith("modules.policy") or (
                isinstance(n, ast.ImportFrom) and n.level and (n.module or "").startswith("policy")):
            if any(a.name in INTERNALS for a in n.names):
                hit("lattice_internals")
    return out


def scan(root: Path = MODULES) -> dict[str, dict[str, int]]:
    found = {}
    for p in sorted(root.rglob("*.py")):
        rel = p.relative_to(root)
        if rel.parts[0] == "policy" or "tests" in rel.parts:
            continue
        counts = scan_source(p.read_text())
        if counts:
            found[rel.as_posix()] = counts
    return found


def findings(root: Path = MODULES, allow: dict | None = None) -> list[dict]:
    allow = json.loads(ALLOWLIST.read_text()) if allow is None else allow
    found = scan(root)
    out = []
    for path, counts in found.items():
        allowed = (allow.get(path) or {}).get("counts", {})
        for kind, n in sorted(counts.items()):
            if n > allowed.get(kind, 0):
                out.append({"code": kind, "path": path, "count": n, "allowed": allowed.get(kind, 0)})
    for path, entry in allow.items():
        if found.get(path, {}) != entry.get("counts", {}):
            for kind, n in entry.get("counts", {}).items():
                if found.get(path, {}).get(kind, 0) < n:
                    out.append({"code": "allowlist_stale", "path": path, "kind": kind, "allowed": n,
                                "count": found.get(path, {}).get(kind, 0)})
    return out


def main(argv=None) -> int:
    f = findings()
    print(json.dumps({"findings": f}, indent=1))
    return 1 if f else 0


if __name__ == "__main__":
    sys.exit(main())
