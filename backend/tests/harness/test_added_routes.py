"""Tribe 5 P0: an undeclared route, a missing declared route or a duplicate declaration fails the harness (REQ-2)."""
import asyncio
import copy
import sys
import types
from pathlib import Path

import pytest
from fastapi import APIRouter

sys.path.insert(0, str(Path(__file__).parent))
import checks  # noqa: E402
import added_routes  # noqa: E402


def _ctx(extra_router=None):
    cur = checks.load_app("t5_cur", (checks.BACKEND / "server.py").read_text())
    if extra_router is not None:
        cur.app.include_router(extra_router)
    return types.SimpleNamespace(current=cur)  # D-106: the baseline is the committed snapshot, baseline_t1.json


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


# ---------------------------------------------------------------- D-106: the snapshot baseline, one planted failure each
def _snapshot_with(change):
    snap = copy.deepcopy(checks.baseline_t1())
    change(snap)
    return lambda: snap


def test_snapshot_cites_a_source_for_every_route():
    routes = checks.baseline_t1()["routes"]
    assert len(routes) == 11 and all("route-matrix.md:" in r["source"] for r in routes)
    assert set(checks.baseline_t1()["schema"]["paths"]) == {"/api/", "/api/status"}


def test_baseline_route_missing_from_the_app_fails(monkeypatch):
    monkeypatch.setattr(checks, "baseline_t1", _snapshot_with(
        lambda s: s["routes"].append({"method": "GET", "path": "/api/t1-legacy", "source": "planted"})))
    with pytest.raises(AssertionError, match="baseline routes missing.*/api/t1-legacy"):
        asyncio.run(checks.api_baseline_route_table_preserved(_ctx()))


def test_declared_route_already_in_the_baseline_fails(monkeypatch):
    monkeypatch.setattr(checks, "declared_pairs", lambda: added_routes.declared_pairs() | {("/api/status", "GET")})
    with pytest.raises(AssertionError, match="already in the baseline.*/api/status"):
        asyncio.run(checks.api_baseline_route_table_preserved(_ctx()))


def test_changed_baseline_path_schema_fails(monkeypatch):
    monkeypatch.setattr(checks, "baseline_t1", _snapshot_with(
        lambda s: s["schema"]["paths"]["/api/"]["get"].update(summary="planted change")))
    with pytest.raises(AssertionError, match="baseline schema paths changed.*/api/"):
        asyncio.run(checks.api_baseline_schema_unchanged(_ctx()))


def test_changed_baseline_component_schema_fails(monkeypatch):
    monkeypatch.setattr(checks, "baseline_t1", _snapshot_with(
        lambda s: s["schema"]["components"]["schemas"]["StatusCheck"]["properties"].update(planted={"type": "string"})))
    with pytest.raises(AssertionError, match="baseline component schemas changed.*StatusCheck"):
        asyncio.run(checks.api_baseline_schema_unchanged(_ctx()))
