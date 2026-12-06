"""Tribe 18 P1 · CS-022 Block (REQ-101..105, JRN-79..82 backend; Q-1, Q-2, Q-3, Q-7). Fake store only (D-56)."""
import asyncio
import json
import statistics
import time

import httpx
import pytest
from fastapi.exceptions import RequestValidationError

from modules import policy
from modules.identity.tests.support import H, app as id_app, ident  # noqa: F401
from modules.platform_api import budgets
from modules.platform_api.budgets import BudgetMiddleware
from modules.platform_api.idempotency import IdempotencyMiddleware
from modules.platform_api.problems import validation_problem
from modules.platform_flags import cli as flags_cli
from modules.identity import deletion_routes
from modules.platform_storage import routes as storage_routes
from modules.policy import providers
from modules.policy.providers import CampusMembership, Providers
from modules.profile import routes as profile_routes, store
from modules.relationships import moderation, mute_routes, routes as block_routes, store as blocks
from modules.relationships.provider import Blocks
from tests.test_t16_p1_uploads import bulk, stor  # noqa: F401
from tests.test_t16_p2_reads import grant, rd  # noqa: F401
from tests.test_t17_p1_policy_profile import ME, World, me_id, prof, signed_in  # noqa: F401
from tests.test_t17_p3_avatar import AV, av, image, upload  # noqa: F401

from pathlib import Path

MEASURE = Path(__file__).resolve().parents[2] / "docs/evidence/tribe/phase-018/P1/measure.json"
B = "/api/v1/blocks"
CARD = "/api/v1/profiles/{}/card"
MEDIA = "/api/v1/storage/media/{}"


@pytest.fixture()
def bl(av):
    db, sink, fake = av
    flags_cli.set_rule(db, "relationships.blocks", "environment", "preview", True, "tests", "on in preview")
    yield db, sink, fake
    providers.use(None)


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


from modules.safety import routes as reports_routes  # noqa: E402 - T19 P1


def run(fn):
    async def go():
        budgets.reset()
        a = id_app()
        for r in (profile_routes.router, profile_routes.cards, storage_routes.router, block_routes.router,
                  mute_routes.router, deletion_routes.router, reports_routes.router):  # T18 P2/P3a; T19 P1 reports
            a.include_router(r)
        a.add_exception_handler(RequestValidationError, validation_problem)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=BudgetMiddleware(IdempotencyMiddleware(a))),
                                     base_url="http://t", headers=H, timeout=120) as c:
            return await fn(c)
    return asyncio.run(go())


def campus_world(*accounts):
    """Every account a verified member of one campus, with the REAL relationship provider (the blocks)."""
    w = World(accounts[0])
    for a in accounts:
        w.campus[a] = CampusMembership("CAMPUS_A_001", True, True)
    p = w.providers()
    providers.use(Providers(p.membership, Blocks(), p.eligibility, providers.REAL.lifecycle))  # T18 P3a: + closing


async def member(c, sink, email, name):
    """A signed-in member with a Campus name and a photo: (auth, account id, handle, avatar asset id)."""
    auth = await signed_in(c, sink, email)
    r = await c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {"display_name": {"value": name}}})
    uid = await upload(c, auth, image(size=(48, 48)))
    r = await c.post(AV, headers=auth, json={"upload_id": uid, "profile_rev": r.json()["profile_rev"]})
    me = r.json()
    return auth, await me_id(c, auth), me["handle"], me["fields"]["avatar"]["value"]["asset_id"]


async def surfaces(c, auth, handle, aid):
    """What `auth` gets from another member's surfaces now: card, avatar grant, avatar media through a fresh grant."""
    card = await c.get(CARD.format(handle), headers=auth)
    g = await grant(c, auth, aid)
    media = await c.get(MEDIA.format(aid), headers={**auth, "x-read-grant": g.json()["read_grant"]}) \
        if g.status_code == 201 else None
    return card, g, media


def _same_404(r, unknown_r, real: str, fake: str):
    return r.status_code == 404 and r.content.replace(real.encode(), fake.encode()) == unknown_r.content \
        and r.headers.get("content-type") == unknown_r.headers.get("content-type")


# ----------------------------------------------------------------------------------- JRN-79, Q-1, Q-3 (JRN-81)
def test_jrn79_q1_q3_block_denies_every_surface_both_ways_identically_to_unavailable(bl):
    db, sink, fake = bl

    async def go(c):
        a, a_id, a_h, a_av = await member(c, sink, "t18a@example.com", "Asha")
        b, b_id, b_h, b_av = await member(c, sink, "t18b@example.com", "Bilal")
        campus_world(a_id, b_id)
        before = [await surfaces(c, b, a_h, a_av), await surfaces(c, a, b_h, b_av)]
        epochs = {x: store.view(await store.get(store.db(), x))["policy_epoch"] for x in (a_id, b_id)}
        r = await c.post(B, headers=a, json={"handle": b_h})
        after = [await surfaces(c, b, a_h, a_av), await surfaces(c, a, b_h, b_av)]
        epochs2 = {x: store.view(await store.get(store.db(), x))["policy_epoch"] for x in (a_id, b_id)}
        unknown_h, unknown_aid = "pf_" + "0" * 20, "ast_" + "0" * 26
        u_card = await c.get(CARD.format(unknown_h), headers=b)
        u_grant = await grant(c, b, unknown_aid)
        own = [(await c.get(ME, headers=x)).status_code for x in (a, b)]
        prev = [(await c.get(ME + "/preview?as=campus", headers=x)).status_code for x in (a, b)]
        return a_id, b_id, a_h, b_h, a_av, b_av, before, r, after, epochs, epochs2, u_card, u_grant, own, prev, unknown_h, unknown_aid
    (a_id, b_id, a_h, b_h, a_av, b_av, before, r, after, epochs, epochs2, u_card, u_grant, own, prev,
     unknown_h, unknown_aid) = run(go)
    for card, g, media in before:  # control: campus mates see each other before the block
        assert card.status_code == 200 and g.status_code == 201 and media.status_code == 200 and media.content
    assert r.status_code == 200 and r.json() == {"handle": b_h, "blocked": True}
    allows = 0
    for (card, g, media), handle, aid in zip(after, (a_h, b_h), (a_av, b_av)):
        allows += (card.status_code != 404) + (g.status_code != 404) + (media is not None)
        assert _same_404(card, u_card, handle, unknown_h)  # Q-3: byte-identical to an unknown handle
        assert _same_404(g, u_grant, aid, unknown_aid)
    assert allows == 0  # Q-1: 0 allows across both directions × card, avatar grant, avatar media
    assert own == [200, 200] and prev == [200, 200]  # /me and my own preview: unaffected
    assert all(epochs2[x] == epochs[x] + 1 for x in (a_id, b_id))  # both epochs bump
    doc = db[blocks.BLOCKS].find_one({"_id": blocks.pair_id(a_id, b_id)})
    evs = doc.get("pending_events", []) + list(db.events_outbox.find({"entity_id": doc["_id"]}))
    rv = [e for e in evs if e["type"] == "trust.revoked"]  # T21 P3: the block's one revocation entry, same write
    evs = [e for e in evs if e["type"] != "trust.revoked"]
    assert len(rv) == 1 and set(rv[0]) - {"ledger"} <= {"event_id", "type", "entity_id", "rev", "at"}
    assert rv[0]["entity_id"].startswith("rvk_") and rv[0]["ledger"]["cause"] == "block"  # the relay strips `ledger`
    assert len(evs) == 1 and evs[0]["type"] == "policy.relationship_changed" and evs[0]["entity_id"].startswith("blk_")
    assert set(evs[0]) <= {"_id", "event_id", "type", "entity_id", "rev", "at", "todo", "seq", "v"}
    assert a_id not in json.dumps(evs, default=str) and b_id not in json.dumps(evs, default=str)  # IDs only, never who
    _measure("Q-1", {"directions": 2, "surfaces": ["card", "avatar_grant", "avatar_media"], "allows": allows,
                     "unaffected": {"/me": own, "own_preview": prev}})


# ----------------------------------------------------------------------------- JRN-80, Q-2 (200 races)
def test_jrn80_q2_pre_block_grant_etag_and_queued_effect_are_refused_at_use(bl):
    db, sink, fake = bl
    ROUNDS = 70  # x 3 kinds (grant, ETag, queued effect) = 210 races

    async def effect(owner, viewer):
        """A fixture consumer: a queued 'show the owner's card to the viewer' effect. It re-checks the policy at
        effect time, as every future consumer (feed, notifications, chat) must."""
        return await store.read_for(store.db(), viewer, owner)

    async def go(c):
        a, a_id, a_h, a_av = await member(c, sink, "t18ra@example.com", "Ravi")
        b, b_id, b_h, _ = await member(c, sink, "t18rb@example.com", "Bina")
        campus_world(a_id, b_id)
        served = {"grant": 0, "etag": 0, "effect": 0}
        for _ in range(ROUNDS):
            g = (await grant(c, b, a_av)).json()["read_grant"]
            tag = (await c.get(CARD.format(a_h), headers=b)).headers["etag"]
            queued = (a_id, b_id)
            assert (await c.post(B, headers=a, json={"handle": b_h})).status_code == 200
            m = await c.get(MEDIA.format(a_av), headers={**b, "x-read-grant": g})
            e = await c.get(CARD.format(a_h), headers={**b, "if-none-match": tag})
            fx = await effect(*queued)
            served["grant"] += len(m.content) if m.status_code == 200 else 0
            served["etag"] += (e.status_code in (200, 304)) * 1
            served["effect"] += len(fx)
            assert (await c.delete(f"{B}/{b_h}", headers=a)).status_code == 200
        return served
    served = run(go)
    assert served == {"grant": 0, "etag": 0, "effect": 0}  # Q-2: 0 bytes or fields
    _measure("Q-2", {"races": ROUNDS * 3, "served": served})


# ------------------------------------------------------------------------------------------- JRN-81, JRN-82
def test_jrn81_jrn82_oracle_initiator_only_unblock_and_my_list(bl):
    db, sink, fake = bl

    async def go(c):
        a, a_id, a_h, a_av = await member(c, sink, "t18la@example.com", "Lata")
        b, b_id, b_h, _ = await member(c, sink, "t18lb@example.com", "Bo")
        others = [await member(c, sink, f"t18l{i}@example.com", f"M{i}") for i in range(3)]
        campus_world(a_id, b_id, *[o[1] for o in others])
        unknown = "pf_" + "1" * 20
        out = {"a_blocks_b": await c.post(B, headers=a, json={"handle": b_h}),
               "again": await c.post(B, headers=a, json={"handle": b_h}),
               "b_blocks_a_too": await c.post(B, headers=b, json={"handle": a_h}),
               "self": await c.post(B, headers=a, json={"handle": a_h}),
               "unknown": await c.post(B, headers=a, json={"handle": unknown})}
        for o in others:
            await c.post(B, headers=a, json={"handle": o[2]})
        out["b_unblock_unknown"] = await c.delete(f"{B}/{unknown}", headers=b)
        out["b_list"] = await c.get(B, headers=b)
        out["b_unblock_a"] = await c.delete(f"{B}/{a_h}", headers=b)  # B's own block on A: allowed (B is in by)
        out["b_unblock_a_again"] = await c.delete(f"{B}/{a_h}", headers=b)  # now not an initiator: canonical 404
        out["card_still_blocked"] = await c.get(CARD.format(a_h), headers=b)  # A's block holds
        page1 = await c.get(f"{B}?limit=2", headers=a)
        page2 = await c.get(f"{B}?limit=2&cursor={page1.json()['next_cursor']}", headers=a)
        out["bad_cursor"] = await c.get(f"{B}?cursor=c1.forged.x", headers=a)
        out["a_unblock_b"] = await c.delete(f"{B}/{b_h}", headers=a)
        out["card_restored"] = await c.get(CARD.format(a_h), headers=b)
        out["unblocked_again"] = await c.delete(f"{B}/{b_h}", headers=a)
        return out, page1, page2, a_h, b_h, unknown, [o[2] for o in others]
    out, page1, page2, a_h, b_h, unknown, other_h = run(go)
    assert out["a_blocks_b"].json() == out["again"].json() == {"handle": b_h, "blocked": True}  # idempotent
    assert out["b_blocks_a_too"].json() == {"handle": a_h, "blocked": True}  # same answer: no oracle
    assert out["self"].status_code == 422 and out["self"].json()["code"] == "block_self"
    assert out["unknown"].status_code == 404
    assert out["b_list"].json() == {"blocks": [{"handle": a_h, "blocked_at": out["b_list"].json()["blocks"][0]["blocked_at"]}],
                                    "next_cursor": None}  # only B's own block: never "A blocked me"
    assert out["b_unblock_a"].status_code == 200
    assert _same_404(out["b_unblock_a_again"], out["b_unblock_unknown"], a_h, unknown)  # Q-3: initiator only
    assert out["card_still_blocked"].status_code == 404
    listed = [x["handle"] for x in page1.json()["blocks"] + page2.json()["blocks"]]
    assert sorted(listed) == sorted([b_h, *other_h]) and page1.json()["next_cursor"] and len(set(listed)) == 4
    assert out["bad_cursor"].status_code == 400 and out["bad_cursor"].json()["code"] == "invalid_cursor"
    assert out["a_unblock_b"].json() == {"handle": b_h, "blocked": False}
    assert out["card_restored"].status_code == 200  # unblock restores normal policy
    assert out["unblocked_again"].status_code == 404


def test_block_routes_are_404_while_the_flag_is_off_and_report_survives_a_block(bl):
    db, sink, fake = bl
    flags_cli.set_rule(db, "relationships.blocks", "environment", "preview", False, "tests", "off")

    async def go(c):
        a = await signed_in(c, sink, "t18off@example.com")
        return [(await c.get(B, headers=a)).status_code, (await c.post(B, headers=a, json={"handle": "pf_x"})).status_code,
                (await c.delete(f"{B}/pf_x", headers=a)).status_code]
    assert run(go) == [404, 404, 404]
    assert moderation.can_report("acc_A", "acc_B") is True  # REQ-104: the hook ignores relationships entirely
    assert moderation.can_report("acc_A", "acc_A") is False


# ------------------------------------------------------------------------------------------------------ Q-7
def test_q7_decide_with_real_providers_p95_and_the_fact_lookup(bl):
    db, sink, fake = bl
    o, v, x = "acc_" + "O" * 26, "acc_" + "V" * 26, "acc_" + "X" * 26

    async def go():
        d = blocks.db()
        await blocks.block(d, o, v)
        subj = store.subject({"_id": o, "fields": {}, "policy_epoch": 1},
                             await providers.owner_facts(o, providers.REAL))
        lookups, viewers = [], []
        for i in range(400):
            t = time.perf_counter()
            viewers.append(await providers.viewer(v if i % 2 else x, o, p=providers.REAL))
            lookups.append((time.perf_counter() - t) * 1000)
        return subj, viewers, lookups
    providers.use(None)
    subj, viewers, lookups = asyncio.run(go())
    assert {w.relation for w in viewers} == {"blocked", "none"}
    us = []
    for i in range(10_000):
        w = viewers[i % len(viewers)]
        t = time.perf_counter()
        dec = policy.decide(w, subj, "display_name")
        us.append((time.perf_counter() - t) * 1e6)
        assert dec.allow is False
    us.sort()
    lookups.sort()
    p95, lk = us[int(0.95 * len(us)) - 1], lookups[int(0.95 * len(lookups)) - 1]
    _measure("Q-7", {"decide_calls": len(us), "decide_p50_us": round(statistics.median(us), 2),
                     "decide_p95_us": round(p95, 2), "lookup_calls": len(lookups),
                     "lookup_p50_ms": round(statistics.median(lookups), 3), "lookup_p95_ms": round(lk, 3)})
    assert p95 <= 500  # Must 500 µs (plan 100), the fact lookup excluded and measured beside it
