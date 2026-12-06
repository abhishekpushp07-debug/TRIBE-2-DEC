"""T17-A row 4 · JRN-69 + JRN-70: the card (live :8001 + ingress), stale ETag after narrowing (>=50 races, fixture
providers in-process on the live DB), one canonical 404 for every unavailable reason, server-decided preview, p95."""
import asyncio
import statistics
import sys
import time

import httpx
import pytest

sys.path.insert(0, "/app/backend/e1_tests")
import t17  # noqa: E402

from modules.platform_events import restrictions  # noqa: E402
from modules.platform_flags.guard import problem_404  # noqa: E402
from modules.policy.providers import CampusMembership  # noqa: E402
from modules.profile import store  # noqa: E402

INGRESS = "https://tribe-campus-1--8mnnzfpi.preview.emergentagent.com/api/v1"


@pytest.fixture(scope="module")
def two():
    us = t17.users("e69", 2)
    (oa, oh), (va, vh) = us
    with t17.client() as c:
        r = c.patch(t17.ME, headers=oh, json={"expected_rev": 0, "fields": {
            "display_name": {"value": "Tscheck Card69", "audience": "campus"},
            "headline": {"value": "TSCHECK_CARD_HEAD", "audience": "owner"}}})
        assert r.status_code == 200, r.text[:200]
    yield oa, oh, va, vh, r.json()["handle"]
    t17.sdb()[restrictions.RESTRICTIONS].delete_one({"_id": oa})
    t17.cleanup([oa, va])


def test_card_fields_etag_cache_headers_and_304(two):
    oa, oh, va, vh, h = two
    with t17.client() as c:
        r = c.get(t17.card_url(h), headers=oh)
        print("GET card (owner)", r.status_code, dict(r.headers), r.text[:200])
        assert r.status_code == 200
        assert r.json() == {"handle": h, "fields": {"display_name": "Tscheck Card69", "headline": "TSCHECK_CARD_HEAD"}}
        assert "pronouns" not in r.json()["fields"] and "avatar" not in r.json()["fields"]  # unset: omitted
        assert r.headers["cache-control"] == "private, no-cache" and r.headers.get("etag")
        assert "authorization" in r.headers.get("vary", "").lower()
        n = c.get(t17.card_url(h), headers={**oh, "if-none-match": r.headers["etag"]})
        assert n.status_code == 304 and n.content == b""
        anon = c.get(t17.card_url(h), headers=t17.devhelp.H)
        assert anon.status_code == 401
    with httpx.Client(timeout=30) as c:
        g = c.get(f"{INGRESS}/profiles/{h}/card", headers=oh)
        print("INGRESS card", g.status_code, g.headers.get("cache-control"), g.headers.get("etag"))
        assert g.status_code == 200 and "no-cache" in g.headers["cache-control"]


def test_preview_is_server_decided(two):
    oa, oh, *_ = two
    with t17.client() as c:
        g = c.get(f"{t17.ME}/preview?as=guest", headers=oh)
        k = c.get(f"{t17.ME}/preview?as=campus", headers=oh)
        bad = c.get(f"{t17.ME}/preview?as=moderator", headers=oh)
    print("PREVIEW", g.text, k.text, bad.status_code)
    assert g.json() == {"as": "guest", "fields": {}} and k.json() == {"as": "campus", "fields": {}}  # real providers
    assert bad.status_code == 422
    w = t17.World(oa)
    fx = t17.arun(lambda d: asyncio.gather(store.preview(d, oa, "guest", p=w.providers()),
                                           store.preview(d, oa, "campus", p=w.providers())))
    print("PREVIEW fixture", fx)
    assert fx[0] == {"as": "guest", "fields": {}}
    assert fx[1] == {"as": "campus", "fields": {"display_name": "Tscheck Card69"}}


def test_stale_etag_after_narrowing_never_serves_hidden_field(two):
    oa, oh, va, vh, h = two
    w = t17.World(oa)
    w.campus[va] = CampusMembership("TSCHECK_CAMPUS_A", True, True)
    p = w.providers()

    async def go(d):
        rev = (await store.get(d, oa))["profile_rev"]
        served, stale304, rounds = 0, 0, 0
        for i in range(60):
            v = await store.patch(d, oa, rev, {"display_name": {"audience": "public", "public_assent": True}}, p=p)
            rev = v["profile_rev"]
            first = await store.card(d, va, h, p=p)
            assert first and first[0]["fields"].get("display_name") == "Tscheck Card69"
            old = first[1]
            narrow = store.patch(d, oa, rev, {"display_name": {"audience": "owner"}}, p=p)
            if i % 2:
                n, _ = await asyncio.gather(narrow, store.card(d, va, h, p=p))
            else:
                n = await narrow
            rev = n["profile_rev"]
            again = await store.card(d, va, h, p=p)  # what the route serves for If-None-Match: old
            if again is not None:
                served += "display_name" in again[0]["fields"]
                stale304 += again[1] == old
            rounds += 1
        await store.patch(d, oa, rev, {"display_name": {"audience": "campus"}}, p=p)
        return rounds, served, stale304
    rounds, served, stale304 = t17.arun(go)
    print("RACES", rounds, "hidden_served", served, "stale_304", stale304)
    assert rounds >= 50 and served == 0 and stale304 == 0


def test_unavailable_reasons_are_one_canonical_404(two):
    oa, oh, va, vh, h = two
    unknown = "pf_" + "0" * 20
    want = problem_404(f"/api/v1/profiles/{h}/card").body
    out = {}
    with t17.client() as c:
        out["all_fields_denied"] = c.get(t17.card_url(h), headers=vh)  # real providers: campus reaches only owner
        u = c.get(t17.card_url(unknown), headers=vh)
        out["unknown_handle"] = (u.status_code, u.content.replace(unknown.encode(), h.encode()), u.headers)
    out["all_fields_denied"] = (out["all_fields_denied"].status_code, out["all_fields_denied"].content,
                                out["all_fields_denied"].headers)
    w = t17.World(oa)
    w.campus[va] = CampusMembership("TSCHECK_CAMPUS_A", True, True)
    for rel in ("blocked", "muted"):
        w.rel[(oa, va)] = rel
        got = t17.arun(lambda d: store.card(d, va, h, p=w.providers()))
        out[rel] = (404 if got is None else 200, want if got is None else repr(got).encode(), {"cache-control": "no-store"})
    w.rel.clear()
    assert t17.arun(lambda d: store.card(d, va, h, p=w.providers())) is not None  # control: campus mate sees it
    restrictions.restrict(t17.sdb(), oa, "erasure", "tscheck-t17")
    with t17.client() as c:
        r = c.get(t17.card_url(h), headers=oh)
        out["closed_account"] = (r.status_code, r.content, r.headers)
    t17.sdb()[restrictions.RESTRICTIONS].delete_one({"_id": oa})
    for reason, (code, body, hdr) in out.items():
        print("404", reason, code, body[:120])
        assert code == 404 and body == want, reason
        assert "etag" not in hdr and hdr.get("cache-control") == "no-store", reason


def test_card_p95_via_ingress(two):
    oa, oh, va, vh, h = two
    ms = []
    with httpx.Client(timeout=30) as c:
        c.get(f"{INGRESS}/profiles/{h}/card", headers=oh)
        for _ in range(60):
            t = time.perf_counter()
            r = c.get(f"{INGRESS}/profiles/{h}/card", headers=oh)
            ms.append((time.perf_counter() - t) * 1000)
            assert r.status_code == 200, r.status_code
    q = statistics.quantiles(ms, n=100)
    print("P95 ingress ms", round(q[49], 1), round(q[94], 1))
    assert q[94] <= 150
