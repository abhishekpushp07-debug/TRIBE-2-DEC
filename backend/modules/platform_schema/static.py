"""No whole-document replacement in owned writers (Tribe 10 P1, REQ-5).

An older binary that replaces a whole document drops every field it doesn't know, so writers use field-level
updates only. `scan` finds `replace_one`, `find_one_and_replace` and `ReplaceOne` calls in Python source.
"""
from __future__ import annotations

import ast

BANNED = ("replace_one", "find_one_and_replace", "ReplaceOne")


def scan(source: str) -> list[tuple[int, str]]:
    """(line, call name) for every whole-document replacement call in `source`."""
    hits = []
    for node in ast.walk(ast.parse(source)):
        if isinstance(node, ast.Call):
            f = node.func
            name = f.attr if isinstance(f, ast.Attribute) else (f.id if isinstance(f, ast.Name) else None)
            if name in BANNED:
                hits.append((node.lineno, name))
    return sorted(hits)
