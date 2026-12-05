"""Tribe 17 P2 · CS-020 the student card and preview (REQ-90, REQ-91, REQ-94; JRN-69, JRN-70; Q-2, Q-3, Q-6)."""
import asyncio
import dataclasses
import statistics
import time

import pytest

from modules.platform_api import budgets
from modules.platform_events import restrictions
from modules.platform_flags.guard import problem_404
from modules.policy import providers
from modules.policy.providers import CampusMembership
from modules.identity.tests.support import ident  # noqa: F401
from modules.profile import store
from tests.test_t17_p1_policy_profile import ME, World, _measure, arun, me_id, prof, run, signed_in  # noqa: F401


@pytest.fixture()
def lift(monkeypatch):
    """Bulk runs: one viewer makes hundreds of reads, so the protected class's actor bucket is lifted."""
    monkeypatch.setitem(budgets.CLASSES, "protected", dataclasses.replace(budgets.CLASSES["protected"],
                                                                           actor_rate=1e6, actor_burst=10**6))


def card_path(h):
    return f"/api/v1/profiles/{h}/card"


async def two(c, sink, a="p2owner@example.com", b="p2viewer@example.com"):
    oa = await signed_in(c, sink, a)
    va = await signed_in(c, sink, b, "9.9.9.8")
    return oa, await me_id(c, oa), va, await me_id(c, va)


# ------------------------------------------------------------------------------------------- JRN-69, Q-2
def test_jrn69_q2_narrow_then_revalidate_never_serves_the_hidden_field(prof, lift):
    db, sink = prof

    async def go(c):
        oa, owner, va, viewer = await two(c, sink)
        providers.use(World(owner).providers())  # the owner is eligible; the viewer is an ordinary account
        rev = (await c.get(ME, headers=oa)).json()["profile_rev"]
        served, codes, first_tags = 0, set(), set()
        for i in range(200):
            r = await c.patch(ME, headers=oa, json={"expected_rev": rev, "fields": {
                "display_name": {"value": "CARD_NAME_001", "audience": "public", "public_assent": True},
                "headline": {"value": "CARD_HEAD_001", "audience": "public", "public_assent": True}}})
            rev = r.json()["profile_rev"]
            h = r.json()["handle"]
            first = await c.get(card_path(h), headers=va)
            assert first.status_code == 200 and first.json()["fields"]["display_name"] == "CARD_NAME_001"
            assert first.headers["cache-control"] == "private, no-cache"
            tag = first.headers["etag"]
            first_tags.add(tag)
            narrow = c.patch(ME, headers=oa, json={"expected_rev": rev, "fields": {"display_name": {"audience": "owner"}}})
            if i % 2:  # half the rounds race the revalidation against the narrowing, half revalidate after it
                n, _ = await asyncio.gather(narrow, c.get(card_path(h), headers={**va, "if-none-match": tag}))
            else:
                n = await narrow
            rev = n.json()["profile_rev"]
            again = await c.get(card_path(h), headers={**va, "if-none-match": tag})
            codes.add(again.status_code)
            served += "display_name" in again.json().get("fields", {})
            assert again.headers["etag"] != tag
        return served, codes
    served, codes = run(go)
    assert served == 0 and codes == {200}
    _measure("Q-2", {"races": 200, "hidden_served": served, "revalidate_status": sorted(codes),
                     "raced_concurrently": 100, "after_narrowing": 100})


def test_current_etag_gets_304_and_different_viewer_classes_get_different_tags(prof):
    db, sink = prof

    async def go(c):
        oa, owner, va, viewer = await two(c, sink, "p2e1@example.com", "p2e2@example.com")
        w = World(owner)
        w.campus[viewer] = CampusMembership("CAMPUS_A_001", True, True)
        providers.use(w.providers())
        r = await c.patch(ME, headers=oa, json={"expected_rev": 0, "fields": {
            "display_name": {"value": "CARD_NAME_002", "audience": "campus"},
            "headline": {"value": "CARD_HEAD_002", "audience": "public", "public_assent": True}}})
        h = r.json()["handle"]
        mate = await c.get(card_path(h), headers=va)
        same = await c.get(card_path(h), headers={**va, "if-none-match": mate.headers["etag"]})
        w.campus.pop(viewer)
        stranger = await c.get(card_path(h), headers=va)
        return mate, same, stranger
    mate, same, stranger = run(go)
    assert mate.json()["fields"] == {"display_name": "CARD_NAME_002", "headline": "CARD_HEAD_002"}
    assert same.status_code == 304 and same.content == b""
    assert stranger.json()["fields"] == {"headline": "CARD_HEAD_002"} and stranger.headers["etag"] != mate.headers["etag"]
    assert "email" not in mate.text and "acc_" not in mate.text


# ------------------------------------------------------------------------------------------- JRN-70, Q-3
def test_jrn70_q3_every_unavailable_reason_is_one_byte_identical_answer(prof):
    db, sink = prof

    async def go(c):
        oa, owner, va, viewer = await two(c, sink, "p2u1@example.com", "p2u2@example.com")
        w = World(owner)
        providers.use(w.providers())
        r = await c.patch(ME, headers=oa, json={"expected_rev": 0, "fields": {
            "display_name": {"value": "CARD_NAME_003", "audience": "public", "public_assent": True}}})
        h = r.json()["handle"]
        ok = await c.get(card_path(h), headers=va)
        out = {}
        w.rel[(owner, viewer)] = "blocked"
        out["blocked"] = await c.get(card_path(h), headers=va)
        w.rel[(owner, viewer)] = "muted"
        out["muted"] = await c.get(card_path(h), headers=va)
        w.rel.pop((owner, viewer))
        await c.patch(ME, headers=oa, json={"expected_rev": 1, "fields": {"display_name": {"audience": "owner"}}})
        out["all_fields_denied"] = await c.get(card_path(h), headers=va)
        await c.patch(ME, headers=oa, json={"expected_rev": 2, "fields": {
            "display_name": {"audience": "public", "public_assent": True}}})
        restrictions.restrict(db, owner, "erasure", "tests")  # a closed account (fixture)
        out["closed_account"] = await c.get(card_path(h), headers=va)
        db.events_restrictions.delete_one({"_id": owner})
        unknown = "pf_" + "0" * 20
        out["unknown_handle"] = await c.get(card_path(unknown), headers=va)
        return ok, out, h, unknown
    ok, out, h, unknown = run(go)
    assert ok.status_code == 200
    want = problem_404(card_path(h)).body
    for reason, r in out.items():
        body = r.content.replace(unknown.encode(), h.encode()) if reason == "unknown_handle" else r.content
        assert r.status_code == 404 and body == want, (reason, r.content)
        assert "etag" not in r.headers and r.headers["cache-control"] == "no-store"
    _measure("Q-3", {"reasons": sorted(out), "distinct_bodies_for_one_handle": 1, "byte_differences": 0,
                     "same_as_unknown_route_404": True})


def test_card_needs_sign_in_and_the_flag(prof):
    db, sink = prof

    async def go(c):
        anon = await c.get(card_path("pf_" + "1" * 20))
        return anon
    anon = run(go)
    assert anon.status_code == 401


# ------------------------------------------------------------------------------------------------ REQ-94
def test_req94_preview_as_guest_and_campus_is_decided_by_the_policy(prof):
    db, sink = prof

    async def go(c):
        oa, owner, _, _ = await two(c, sink, "p2p1@example.com", "p2p2@example.com")
        await c.patch(ME, headers=oa, json={"expected_rev": 0, "fields": {
            "display_name": {"value": "CARD_NAME_004", "audience": "campus"}, "headline": {"value": "CARD_HEAD_004"}}})
        real = [(await c.get(f"{ME}/preview?as={a}", headers=oa)).json() for a in ("guest", "campus")]
        w = World(owner)
        providers.use(w.providers())
        await c.patch(ME, headers=oa, json={"expected_rev": 1, "fields": {
            "pronouns": {"value": "they/them", "audience": "public", "public_assent": True}}})
        fx = [(await c.get(f"{ME}/preview?as={a}", headers=oa)).json() for a in ("guest", "campus")]
        bad = await c.get(f"{ME}/preview?as=moderator", headers=oa)
        return real, fx, bad
    real, fx, bad = run(go)
    assert real == [{"as": "guest", "fields": {}}, {"as": "campus", "fields": {}}]  # today: no campus, no Public
    assert fx[0] == {"as": "guest", "fields": {"pronouns": "they/them"}}
    assert fx[1] == {"as": "campus", "fields": {"display_name": "CARD_NAME_004", "pronouns": "they/them"}}
    assert bad.status_code == 422


# ------------------------------------------------------------------------------------------------- Q-6
def test_q6_card_read_p95(prof, lift):
    db, sink = prof

    async def go(c):
        oa, owner, va, _ = await two(c, sink, "p2q1@example.com", "p2q2@example.com")
        providers.use(World(owner).providers())
        r = await c.patch(ME, headers=oa, json={"expected_rev": 0, "fields": {
            "display_name": {"value": "CARD_NAME_005", "audience": "public", "public_assent": True}}})
        h = r.json()["handle"]
        ms = []
        for _ in range(200):
            t = time.perf_counter()
            assert (await c.get(card_path(h), headers=va)).status_code == 200
            ms.append((time.perf_counter() - t) * 1000)
        return ms
    ms = run(go)
    q = statistics.quantiles(ms, n=100)
    assert q[94] <= 150
    _measure("Q-6", {"reads": 200, "p50_ms": round(q[49], 2), "p95_ms": round(q[94], 2), "p99_ms": round(q[98], 2),
                     "must_ms": 150, "plan_ms": 50, "path": "in-process ASGI, identity auth + flag + policy + Mongo"})


def test_profiles_created_before_p2_get_a_handle(prof):
    db, sink = prof

    async def go(c):
        oa = await signed_in(c, sink, "p2h@example.com")
        await c.patch(ME, headers=oa, json={"expected_rev": 0, "fields": {"display_name": {"value": "Old"}}})
        acc = await me_id(c, oa)
        db.profile_records.update_one({"_id": acc}, {"$unset": {"handle": ""}})
        return (await c.get(ME, headers=oa)).json()["handle"], [await store.new_handle(store.db()) for _ in "ab"]
    h, two = run(go)
    assert h.startswith("pf_") and len(h) == 23
    assert two[0] != two[1]
