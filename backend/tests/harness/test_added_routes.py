"""Tribe 5 P0: an undeclared route, a missing declared route or a duplicate declaration fails the harness (REQ-2)."""
import asyncio
import sys
import types
from pathlib import Path

import pytest
from fastapi import APIRouter

sys.path.insert(0, str(Path(__file__).parent))
import checks  # noqa: E402
import added_routes  # noqa: E402


def _ctx(extra_router=None):
    base = checks.load_app("t5_base", checks._git_show(checks.BASELINE_COMMIT, "backend/server.py"))
    cur = checks.load_app("t5_cur", (checks.BACKEND / "server.py").read_text())
    if extra_router is not None:
        cur.app.include_router(extra_router)
    return types.SimpleNamespace(baseline=base, current=cur)


def test_current_app_passes():
    assert "declared once" in asyncio.run(checks.api_baseline_route_table_preserved(_ctx()))
    assert "byte-identical" in asyncio.run(checks.api_baseline_schema_unchanged(_ctx()))


def test_undeclared_route_fails_and_is_named():
    r = APIRouter()
    r.add_api_route("/api/v1/sneaky", lambda: {}, methods=["GET"])
    with pytest.raises(AssertionError, match="/api/v1/sneaky"):
        asyncio.run(checks.api_baseline_route_table_preserved(_ctx(r)))


def test_undeclared_schema_path_fails():
    r = APIRouter()
    r.add_api_route("/api/v1/sneaky", lambda: {}, methods=["GET"])
    with pytest.raises(AssertionError, match="sneaky"):
        asyncio.run(checks.api_baseline_schema_unchanged(_ctx(r)))


def test_missing_declared_route_fails(monkeypatch):
    ghost = added_routes.Added("/api/v1/ghost", frozenset({"GET"}), False, "test")
    monkeypatch.setattr(checks, "declared_pairs", lambda: added_routes.declared_pairs() | {(ghost.path, "GET")})
    with pytest.raises(AssertionError, match="/api/v1/ghost"):
        asyncio.run(checks.api_baseline_route_table_preserved(_ctx()))


def test_duplicate_declaration_fails(monkeypatch):
    monkeypatch.setattr(checks, "duplicates", lambda: ["/api/docs"])
    with pytest.raises(AssertionError, match="more than once"):
        asyncio.run(checks.api_baseline_route_table_preserved(_ctx()))


def test_each_route_declared_once_with_reference():
    assert not added_routes.duplicates()
    assert all(a.ref for a in added_routes.ADDED_ROUTES)
