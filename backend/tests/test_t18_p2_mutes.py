"""Tribe 18 P2 · CS-023 Mute (REQ-107..109, JRN-84/85 backend; Q-4 and the filter_candidates cost). Fake store only."""
import asyncio
import statistics
import time
from datetime import datetime, timedelta, timezone

import pytest

from modules import policy
from modules.identity.tests.support import ident  # noqa: F401
from modules.platform_flags import cli as flags_cli
from modules.policy import providers
from modules.profile import store
from modules.relationships import store as rel
from tests.test_t16_p1_uploads import bulk, stor  # noqa: F401
from tests.test_t16_p2_reads import rd  # noqa: F401
from tests.test_t17_p1_policy_profile import ME, prof, signed_in  # noqa: F401
from tests.test_t17_p3_avatar import av  # noqa: F401
import json
from pathlib import Path

from tests.test_t18_p1_blocks import B, CARD, bl, campus_world, member, run  # noqa: F401

MEASURE = Path(__file__).resolve().parents[2] / "docs/evidence/tribe/phase-018/P2/measure.json"

M = "/api/v1/mutes"


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


@pytest.fixture()
def mu(bl, monkeypatch):
    db, sink, fake = bl
    flags_cli.set_rule(db, "relationships.mutes", "environment", "preview", True, "tests", "on in preview")
    yield db, sink, fake


def feed(authors: list[str], n: int = 60) -> list[dict]:
    """A fixture feed: n items round-robin over the authors, in a fixed order, paged by position."""
    return [{"id": f"itm_{i:04d}", "author_id": authors[i % len(authors)]} for i in range(n)]


def page(items: list[dict], cursor: int, size: int = 20) -> tuple[list[dict], int]:
    return items[cursor:cursor + size], cursor + size


# ------------------------------------------------------------------------------------------- JRN-84, REQ-109
def test_jrn84_mute_filters_the_viewers_feed_even_with_an_old_cursor_and_changes_nothing_for_the_target(mu):
    db, sink, fake = mu

    async def go(c):
        a, a_id, a_h, _ = await member(c, sink, "t18ma@example.com", "Anu")
        b, b_id, b_h, _ = await member(c, sink, "t18mb@example.com", "Bao")
        _, x_id, _, _ = await member(c, sink, "t18mx@example.com", "Xi")
        campus_world(a_id, b_id, x_id)
        items = feed([b_id, x_id, a_id])
        first, old_cursor = page(items, 0)  # page 1 fetched, the cursor for page 2 captured before the mute
        b_sees_a = await c.get(CARD.format(a_h), headers=b)
        epoch_b = store.view(await store.get(store.db(), b_id))["policy_epoch"]
        outbox = db.events_outbox.count_documents({})
        r = await c.post(M, headers=a, json={"handle": b_h, "duration": "8h"})
        page2, _ = page(items, old_cursor)
        out = {"filtered": await policy.filter_candidates(a_id, page2),
               "unfiltered_for_b": await policy.filter_candidates(b_id, page2),
               "a_card_of_b": await c.get(CARD.format(b_h), headers=a),
               "b_card_of_a": await c.get(CARD.format(a_h), headers=b), "b_sees_a": b_sees_a,
               "epoch_b": (epoch_b, store.view(await store.get(store.db(), b_id))["policy_epoch"]),
               "outbox": (outbox, db.events_outbox.count_documents({})), "mute": r,
               "b_list": await c.get(M, headers=b), "a_list": await c.get(M, headers=a)}
        return out, page2, a_id, b_id, b_h, first
    out, page2, a_id, b_id, b_h, first = run(go)
    assert out["mute"].status_code == 200 and out["mute"].json()["muted"] is True and out["mute"].json()["until"]
    assert [i for i in page2 if i["author_id"] == b_id] and not [i for i in out["filtered"] if i["author_id"] == b_id]
    assert len(out["filtered"]) == len(page2) - sum(i["author_id"] == b_id for i in page2)
    assert out["unfiltered_for_b"] == page2  # B's view of everything is unchanged
    mark = out["a_card_of_b"].json()["muted"]
    assert out["a_card_of_b"].status_code == 200 and mark["until"]  # the marker, on the viewer's own answer only
    assert out["b_card_of_a"].content == out["b_sees_a"].content and "muted" not in out["b_card_of_a"].json()
    assert out["b_card_of_a"].headers["etag"] == out["b_sees_a"].headers["etag"]  # the target's ETag is unchanged
    assert out["epoch_b"][0] == out["epoch_b"][1]  # no epoch bump for the target
    assert out["outbox"][0] == out["outbox"][1]  # no event at all: nothing B's surfaces (or B) could see
    assert db[rel.MUTES].count_documents({"pending_events": {"$exists": True}}) == 0
    assert out["b_list"].json() == {"mutes": [], "next_cursor": None}  # B can't learn of it
    item = out["a_list"].json()["mutes"][0]
    assert item["handle"] == b_h and 8 * 3600 - 60 < item["seconds_left"] <= 8 * 3600


def test_mute_rules_scope_durations_self_unknown_unmute_and_the_flag(mu):
    db, sink, fake = mu

    async def go(c):
        a, a_id, a_h, _ = await member(c, sink, "t18mr@example.com", "Ria")
        others = [await member(c, sink, f"t18mo{i}@example.com", f"O{i}") for i in range(3)]
        unknown = "pf_" + "2" * 20
        out = {"topic": await c.post(M, headers=a, json={"handle": others[0][2], "duration": "8h", "scope": "topic"}),
               "bad_duration": await c.post(M, headers=a, json={"handle": others[0][2], "duration": "2h"}),
               "self": await c.post(M, headers=a, json={"handle": a_h, "duration": "8h"}),
               "unknown": await c.post(M, headers=a, json={"handle": unknown, "duration": "8h"})}
        for o, d in zip(others, ("7d", "30d", "until_removed")):
            out[d] = await c.post(M, headers=a, json={"handle": o[2], "duration": d})
        out["remute"] = await c.post(M, headers=a, json={"handle": others[0][2], "duration": "8h"})
        p1 = await c.get(f"{M}?limit=2", headers=a)
        p2 = await c.get(f"{M}?limit=2&cursor={p1.json()['next_cursor']}", headers=a)
        out["unmute"] = await c.delete(f"{M}/{others[1][2]}", headers=a)
        out["unmute_again"] = await c.delete(f"{M}/{others[1][2]}", headers=a)
        out["unmute_unknown"] = await c.delete(f"{M}/{unknown}", headers=a)
        return out, p1, p2, [o[2] for o in others], a_id, [o[1] for o in others], unknown
    out, p1, p2, oh, a_id, oid, unknown = run(go)
    assert out["topic"].status_code == 422 and out["topic"].json()["code"] == "mute_scope_unavailable"
    assert out["bad_duration"].status_code == 422
    assert out["self"].status_code == 422 and out["self"].json()["code"] == "mute_self"
    assert out["unknown"].status_code == 404
    assert out["until_removed"].json()["until"] is None
    doc = db[rel.MUTES].find_one({"_id": rel.mute_id(a_id, oid[0])})
    assert doc["rev"] == 2  # the re-mute replaced the 7 d mute (CAS on rev), one document
    assert db[rel.MUTES].count_documents({"viewer": a_id}) == 2  # 3 muted, 1 unmuted (removed)
    rows = p1.json()["mutes"] + p2.json()["mutes"]
    assert sorted(r["handle"] for r in rows) == sorted(oh) and p1.json()["next_cursor"]
    left = {r["handle"]: r["seconds_left"] for r in rows}
    assert left[oh[2]] is None and 30 * 86400 - 60 < left[oh[1]] <= 30 * 86400 and left[oh[0]] <= 8 * 3600
    assert out["unmute"].json() == {"handle": oh[1], "muted": False, "until": None}
    assert out["unmute_again"].status_code == 404
    assert out["unmute_again"].content.replace(oh[1].encode(), unknown.encode()) == out["unmute_unknown"].content


def test_mute_routes_are_404_while_the_flag_is_off(mu):
    db, sink, fake = mu
    flags_cli.set_rule(db, "relationships.mutes", "environment", "preview", False, "tests", "off")

    async def go(c):
        a = await signed_in(c, sink, "t18moff@example.com")
        return [(await c.get(M, headers=a)).status_code,
                (await c.post(M, headers=a, json={"handle": "pf_x", "duration": "8h"})).status_code,
                (await c.delete(f"{M}/pf_x", headers=a)).status_code]
    assert run(go) == [404, 404, 404]


# --------------------------------------------------------------------------------------------- JRN-85, Q-4
def test_jrn85_q4_200_expiries_with_clock_jumps_nothing_reapplies_and_a_remute_survives_the_sweeper(mu, monkeypatch):
    db, sink, fake = mu
    t0 = datetime(2026, 12, 6, 9, 0, tzinfo=timezone.utc)
    now = {"t": t0}
    monkeypatch.setattr(rel, "clock", lambda: now["t"])
    viewer = "acc_" + "V" * 26
    N = 200
    targets = [f"acc_T{i:025d}" for i in range(N)]

    async def go():
        d = rel.db()
        stats = {"active_past_until": 0, "reapplied": 0, "active_before_until": 0, "remute_kept": 0, "swept": 0,
                 "swept_again": 0}
        for t in targets:
            await rel.mute(d, viewer, t, "8h")
        revs = {doc["_id"]: doc["rev"] async for doc in d[rel.MUTES].find({"viewer": viewer})}
        now["t"] = t0 + timedelta(hours=8) - timedelta(seconds=1)
        stats["active_before_until"] = sum([await rel.muted(d, viewer, t) is not None for t in targets])
        for jump in (timedelta(hours=8), timedelta(hours=8, seconds=1), timedelta(days=3), timedelta(hours=9),
                     timedelta(days=40)):  # forward jumps, repeated evaluation, one step back still past until
            now["t"] = t0 + jump
            stats["active_past_until"] += sum([await rel.muted(d, viewer, t) is not None for t in targets])
            stats["active_past_until"] += len(await rel.hidden(d, viewer, frozenset(targets)))
        # re-mute half of them after expiry; the sweeper's stale read of those must not remove the new mute
        stale = {doc["_id"]: doc async for doc in d[rel.MUTES].find({"viewer": viewer}, {"rev": 1})}
        for t in targets[: N // 2]:
            await rel.mute(d, viewer, t, "7d")
        for doc in stale.values():
            stats["swept"] += await rel.sweep_one(d, doc, now["t"])
        stats["swept_again"] = await rel.sweep_expired(d)
        stats["remute_kept"] = sum([await rel.muted(d, viewer, t) is not None for t in targets[: N // 2]])
        after = {doc["_id"]: doc["rev"] async for doc in d[rel.MUTES].find({"viewer": viewer})}
        stats["reapplied"] = sum(1 for t in targets[N // 2:] if rel.mute_id(viewer, t) in after)
        stats["remute_rev"] = sorted({after[rel.mute_id(viewer, t)] - revs[rel.mute_id(viewer, t)]
                                      for t in targets[: N // 2]})
        return stats
    stats = asyncio.run(go())
    assert stats["active_before_until"] == N
    assert stats["active_past_until"] == 0 and stats["reapplied"] == 0  # Q-4
    assert stats["swept"] == N // 2 and stats["swept_again"] == 0  # idempotent; only the still-expired ones
    assert stats["remute_kept"] == N // 2 and stats["remute_rev"] == [1]  # the newer re-mute is never touched
    _measure("Q-4", {"expiries": N, "evaluations": N * 5 * 2, **stats})


# ----------------------------------------------------------------------------------- filter_candidates cost
def test_filter_candidates_p95_for_a_50_item_page(mu):
    viewer = "acc_" + "W" * 26
    authors = [f"acc_A{i:025d}" for i in range(25)]

    async def go():
        providers.use(None)
        d = rel.db()
        await rel.block(d, viewer, authors[0])
        await rel.mute(d, viewer, authors[1], "8h")
        items = feed(authors, 50)
        ms = []
        for _ in range(300):
            t = time.perf_counter()
            out = await policy.filter_candidates(viewer, items)
            ms.append((time.perf_counter() - t) * 1000)
        return out, ms
    out, ms = asyncio.run(go())
    assert {i["author_id"] for i in out} == set(authors[2:])
    ms.sort()
    p95 = ms[int(0.95 * len(ms)) - 1]
    _measure("filter_candidates", {"page": 50, "authors": 25, "calls": len(ms), "p50_ms": round(statistics.median(ms), 3),
                                   "p95_ms": round(p95, 3), "lookups_per_page": 2})
