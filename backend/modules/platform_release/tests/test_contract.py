"""Tribe 6 P3 (REQ-9, JRN-5): the compatibility check, using in-process apps so planted changes need no deploy."""
from fastapi import FastAPI
from fastapi.testclient import TestClient

from modules.platform_release import contract

CASES = ({"name": "thing", "method": "GET", "path": "/api/thing"},
         {"name": "flags", "method": "GET", "path": "/api/flags", "json_fields": ["payload"]})


def app(thing: dict, payload: str = '{"flags":{"a":true},"context":{"campus":null}}', status: int = 200):
    a = FastAPI()

    @a.get("/api/thing")
    async def _thing():
        from fastapi.responses import JSONResponse
        return JSONResponse(thing, status_code=status)

    @a.get("/api/flags")
    async def _flags():
        return {"signed": True, "payload": payload}

    return a


def run(a):
    return contract.replay("http://t", CASES, TestClient(a))


OLD = {"id": "x", "count": 1, "tags": ["a"], "meta": {"kind": "post", "note": None}}


def recorded():
    return {"cases": run(app(OLD))}


def test_identical_and_additive_changes_pass():
    assert contract.check(recorded(), run(app(OLD))) == []
    more = {**OLD, "extra": 1, "meta": {"kind": "a-new-enum-value", "note": "now a string", "new": True}}
    assert contract.check(recorded(), run(app(more, '{"flags":{"a":true,"b":false},"context":{"campus":"C"},"x":1}'))) == []


def test_removed_field_is_named():
    gone = {k: v for k, v in OLD.items() if k != "count"}
    assert contract.check(recorded(), run(app(gone))) == ["thing.count: removed field"]
    nested = {**OLD, "meta": {"note": None}}
    assert contract.check(recorded(), run(app(nested))) == ["thing.meta.kind: removed field"]


def test_removed_field_inside_a_json_string_field_is_named():
    p = contract.check(recorded(), run(app(OLD, '{"flags":{},"context":{"campus":null}}')))
    assert p == ["flags.payload<json>.flags.a: removed field"]


def test_changed_type_and_null_and_newly_required_input():
    assert contract.check(recorded(), run(app({**OLD, "count": "1"}))) == ["thing.count: type changed number -> string"]
    assert contract.check(recorded(), run(app({**OLD, "id": None}))) == ["thing.id: became null (was string)"]
    assert contract.check(recorded(), run(app({**OLD, "tags": "a"}))) == ["thing.tags: type changed array -> string"]
    assert contract.check(recorded(), run(app({"detail": "field required"}, status=422))) == [
        "thing: 200 -> 422 (newly required input or removed route)"]


def test_an_array_that_becomes_empty_is_unverified_not_failed():
    unv = []
    assert contract.check(recorded(), run(app({**OLD, "tags": []})), unv) == []
    assert unv == ["thing.tags[]: empty array, element shape not verifiable"]
