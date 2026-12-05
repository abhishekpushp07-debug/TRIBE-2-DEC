"""Tribe 16 P2 · CS-176 protected read access (REQ-70..REQ-72, JRN-56, JRN-57, Q-3, Q-7).

Same in-process stack and fake store as P1 (`test_t16_p1_uploads`). The only real provider use is
`test_real_provider_two_reads`: two raw reads of P1's 64 KB test objects, opt-in with `T16_REAL_STORAGE=1`. No new
real object is written.
"""
import asyncio
import dataclasses
import json
import os
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import pytest

from modules.platform_api import budgets
from modules.platform_events import restrictions
from modules.platform_flags import cli as flags_cli
from modules.platform_storage import provider, reads, uploads
from tests.test_t16_p1_uploads import (KB, MB, H, _measure, _p95, bulk, ident, jpeg, png, reserve, run,  # noqa: F401
                                       send, signed_in, stor)

A = "/api/v1/storage/assets"
M = "/api/v1/storage/media"
P1_MEASURE = Path(__file__).resolve().parents[2] / "docs" / "evidence" / "tribe" / "phase-016" / "P1" / "measure.json"


@pytest.fixture()
def rd(stor, bulk, monkeypatch):
    db, sink, fake = stor
    # T17 P3: the served avatar rule is the profile's (policy.media); these T16 storage contract tests keep the T16
    # owner-only rule for raw uploads, which are never served in the product
    from modules.policy import media

    async def owner_only(d, actor, asset):
        return asset.get("owner") == actor
    monkeypatch.setitem(media.RULES, "avatar", owner_only)
    flags_cli.set_rule(db, "platform.storage_reads", "environment", "preview", True, "tests", "on in preview")
    monkeypatch.setitem(budgets.CLASSES, "media", dataclasses.replace(budgets.CLASSES["media"], actor_rate=1e6,
                                                                       actor_burst=10**6, ip_rate=1e6, ip_burst=10**6))
    return db, sink, fake


async def uploaded(c, auth, body=None, ctype="image/jpeg"):
    body = body or jpeg(4 * KB)
    g = (await reserve(c, auth, ctype=ctype, size=len(body))).json()
    r = await send(c, auth, g["upload_id"], g["upload_grant"], body, ctype=ctype)
    assert r.status_code == 200, r.text
    return g["upload_id"], body


async def grant(c, auth, aid):
    return await c.post(f"{A}/{aid}/read-grant", headers=auth)


async def fetch(c, auth, aid, g):
    return await c.get(f"{M}/{aid}", headers={**auth, **({"x-read-grant": g} if g is not None else {})})


def canonical_404(r, path):
    assert r.status_code == 404 and r.headers["content-type"] == "application/problem+json", (r.status_code, r.text)
    assert r.json() == {"type": "about:blank", "title": "Not Found", "status": 404, "instance": path}, r.text
    return True


# ------------------------------------------------------------------------------------------------- JRN-56
def test_jrn56_owner_reads_decrypted_bytes_with_private_headers_and_others_get_the_same_404(rd):
    db, sink, fake = rd

    async def go(c):
        owner, other = await signed_in(c, sink, "j56o@example.com"), await signed_in(c, sink, "j56x@example.com", "9.9.9.7")
        aid, body = await uploaded(c, owner, png(3 * KB), "image/png")
        g = await grant(c, owner, aid)
        assert g.status_code == 201, g.text
        gj = g.json()
        r = await fetch(c, owner, aid, gj["read_grant"])
        out = {"grant": gj, "read": r, "body": body, "aid": aid}
        # every refusal is the canonical 404, the same as for an asset that does not exist (no oracle)
        ghost = "ast_" + "0" * 26
        out["refusals"] = {
            "other_user_grant": await grant(c, other, aid), "missing_asset_grant": await grant(c, owner, ghost),
            "other_user_with_owners_grant": await fetch(c, other, aid, gj["read_grant"]),
            "missing_grant": await fetch(c, owner, aid, None), "wrong_grant": await fetch(c, owner, aid, "x" * 43),
            "missing_asset_read": await fetch(c, owner, ghost, gj["read_grant"]),
            "other_users_revoke": await c.post(f"{A}/{aid}/revoke", headers=other),
        }
        out["uses"] = [(await fetch(c, owner, aid, gj["read_grant"])).status_code for _ in range(3)]  # 1 used above
        g2 = (await grant(c, owner, aid)).json()
        await uploads.db().storage_grants.update_one({"_id": uploads.grant_digest(g2["read_grant"])},
                                                     {"$set": {"expires_at": datetime.now(timezone.utc) - timedelta(seconds=1)}})
        out["expired"] = await fetch(c, owner, aid, g2["read_grant"])
        rid = (await reserve(c, owner, size=10)).json()["upload_id"]
        out["not_ready"] = await grant(c, owner, rid)
        out["signed_out"] = await c.get(f"{M}/{aid}", headers={"x-read-grant": gj["read_grant"]})
        return out

    out = run(go)
    gj, r, aid = out["grant"], out["read"], out["aid"]
    assert set(gj) == {"read_grant", "expires_at", "max_uses", "content_type", "size"} and gj["max_uses"] == 3
    ttl = datetime.fromisoformat(gj["expires_at"]) - datetime.now(timezone.utc)
    assert timedelta(seconds=50) < ttl <= timedelta(seconds=60)
    assert r.status_code == 200 and r.content == out["body"]
    assert r.headers["cache-control"] == "private, no-store" and r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["content-type"] == "image/png"
    assert r.headers["content-disposition"] == f'inline; filename="avatar-{aid}.png"'
    assert "tribe/" not in json.dumps(dict(r.headers)) and "tribe/" not in json.dumps(gj)
    for name, x in out["refusals"].items():
        path = str(x.request.url.path)
        assert canonical_404(x, path), name
    assert out["uses"] == [200, 200, 404]  # MAX_USES = 3
    assert canonical_404(out["expired"], f"{M}/{aid}") and out["not_ready"].status_code == 404
    assert out["signed_out"].status_code == 401
    rec = db.storage_grants.find_one({"kind": "read", "asset_id": aid})
    assert gj["read_grant"] not in json.dumps(list(db.storage_grants.find()), default=str) and rec["actor"]
    _measure("JRN-56", {"headers": {k: r.headers[k] for k in ("cache-control", "x-content-type-options", "content-type")},
                        "refusals": {k: v.status_code for k, v in out["refusals"].items()},
                        "uses_after_first": out["uses"], "expired": out["expired"].status_code})


# ------------------------------------------------------------------------------------------- JRN-57, Q-3
def test_jrn57_q3_100_grants_revoked_mid_life_serve_0_bytes(rd):
    db, sink, fake = rd

    async def go(c):
        alice = await signed_in(c, sink, "q3a@example.com")
        bob = await signed_in(c, sink, "q3b@example.com", "9.9.9.6")
        a_aid, _ = await uploaded(c, alice)
        b_aid, _ = await uploaded(c, bob)
        a_grants = [(await grant(c, alice, a_aid)).json()["read_grant"] for _ in range(50)]
        b_grants = [(await grant(c, bob, b_aid)).json()["read_grant"] for _ in range(50)]
        before = [(await fetch(c, alice, a_aid, g)).status_code for g in a_grants] + \
                 [(await fetch(c, bob, b_aid, g)).status_code for g in b_grants]  # every grant is mid-life (1 of 3 used)
        r = await c.post(f"{A}/{a_aid}/revoke", headers=alice)  # owner revoke
        bob_id = db.storage_assets.find_one({"_id": b_aid})["owner"]
        restrictions.restrict(db, bob_id, "erasure", "tests")  # the T14 watermark on the owner (no storage write)
        after = [await fetch(c, alice, a_aid, g) for g in a_grants] + [await fetch(c, bob, b_aid, g) for g in b_grants]
        fresh = [await grant(c, alice, a_aid), await grant(c, bob, b_aid)]
        again = await c.post(f"{A}/{a_aid}/revoke", headers=alice)
        return before, r, after, fresh, again, a_aid, b_aid

    before, r, after, fresh, again, a_aid, b_aid = run(go)
    assert before == [200] * 100 and r.status_code == 200 and r.json() == {"asset_id": a_aid, "status": "revoked"}
    served = sum(len(x.content) for x in after if x.status_code == 200)
    assert all(canonical_404(x, str(x.request.url.path)) for x in after) and served == 0  # Q-3 Must 0
    assert all(f.status_code == 404 for f in fresh) and again.status_code == 200  # new grants denied; revoke idempotent
    assert db.storage_assets.find_one({"_id": a_aid})["state"] == "revoked"
    assert db.storage_assets.find_one({"_id": b_aid})["state"] == "ready"  # restriction is read live, not written
    _measure("Q-3", {"grants": len(after), "revoked_by_owner": 50, "restricted_by_watermark": 50,
                     "uses_before": len(before), "bytes_served_after": served,
                     "after_statuses": sorted({x.status_code for x in after}), "new_grants": [f.status_code for f in fresh]})


def test_revoked_or_restricted_during_the_fetch_sends_nothing(rd):
    db, sink, fake = rd

    async def go(c):
        auth = await signed_in(c, sink, "race@example.com")
        aid, _ = await uploaded(c, auth)
        owner = db.storage_assets.find_one({"_id": aid})["owner"]
        d, out = uploads.db(), []
        for i in range(10):
            g = (await grant(c, auth, aid)).json()["read_grant"]

            async def cut(i=i):  # after the bytes were fetched and verified, before they would be sent
                if i % 2:
                    await reads.revoke(d, aid, "system")
                else:
                    restrictions.restrict(db, owner, "privacy_request", "tests")
            try:
                body, _ = await reads.read(d, owner, aid, g, checkpoint=cut)
                out.append(len(body))
            except uploads.Problem as e:
                out.append(e.status)
            if i % 2:
                await d.storage_assets.update_one({"_id": aid}, {"$set": {"state": "ready"}})  # the next round
                await d.storage_grants.update_many({"asset_id": aid}, {"$unset": {"revoked": ""}})
            else:
                await d.events_restrictions.delete_one({"_id": owner})
        return out

    out = run(go)
    assert out == [404] * 10


def test_tampered_ciphertext_is_never_released(rd):
    db, sink, fake = rd

    async def go(c):
        auth = await signed_in(c, sink, "tamper@example.com")
        aid, _ = await uploaded(c, auth)
        path = db.storage_assets.find_one({"_id": aid})["pinned"]["path"]
        ct, t = fake.objects[path]
        fake.objects[path] = (ct[:-1] + bytes([ct[-1] ^ 1]), t)  # one bit of the GCM tag
        g = (await grant(c, auth, aid)).json()["read_grant"]
        return aid, await fetch(c, auth, aid, g)

    aid, r = run(go)
    assert r.status_code == 503 and r.json()["code"] == "storage_unavailable" and r.headers["retry-after"] == "2"
    assert db.storage_audit.find_one({"asset_id": aid, "kind": "read_refused"})["code"] == "integrity"


def test_flag_off_hides_the_read_routes(rd):
    db, sink, _ = rd

    async def go(c):
        auth = await signed_in(c, sink, "rdoff@example.com")
        aid, _ = await uploaded(c, auth)
        time.sleep(0.002)
        flags_cli.set_rule(db, "platform.storage_reads", "environment", "preview", False, "tests", "off")
        from modules.platform_flags import store
        store.reset_cache()
        return [await grant(c, auth, aid), await fetch(c, auth, aid, "g"), await c.post(f"{A}/{aid}/revoke", headers=auth)]

    for r in run(go):
        assert r.status_code == 404 and r.json()["title"] == "Not Found"


# --------------------------------------------------------------------------------------------------- Q-7
@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_q7_grant_and_first_byte_2mb_30_runs(rd):
    db, sink, fake = rd

    async def go(c):
        auth = await signed_in(c, sink, "q7@example.com")
        aid, body = await uploaded(c, auth, jpeg(2 * MB))
        ms = []
        for _ in range(30):
            t0 = time.perf_counter()
            g = (await grant(c, auth, aid)).json()["read_grant"]
            async with c.stream("GET", f"{M}/{aid}", headers={**auth, "x-read-grant": g}) as r:
                assert r.status_code == 200
                async for chunk in r.aiter_bytes():
                    ms.append((time.perf_counter() - t0) * 1000)
                    break
        return ms

    ms = run(go)
    _measure("Q-7", {"runs": len(ms), "p50_ms": round(sorted(ms)[len(ms) // 2], 1), "p95_ms": round(_p95(ms), 1),
                     "max_ms": round(max(ms), 1), "store": "fake (no provider time)"})
    assert len(ms) == 30 and _p95(ms) < 800  # Must 800 (the provider's own get time is added in the evidence)


# --------------------------------------------------------------------------- REQ-71: a media surge vs text
@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_media_surge_sheds_in_its_own_pool_and_text_keeps_its_p95(rd):
    db, sink, fake = rd

    async def go(c):
        auth = await signed_in(c, sink, "surge@example.com")
        aid, _ = await uploaded(c, auth, jpeg(64 * KB))

        async def me_calls(n=60):
            out = []
            for _ in range(n):
                t = time.perf_counter()
                assert (await c.get("/api/v1/auth/me", headers=auth)).status_code == 200
                out.append((time.perf_counter() - t) * 1000)
            return out
        before = await me_calls()
        grants = [(await grant(c, auth, aid)).json()["read_grant"] for _ in range(6)]
        fake.latency = 1.5  # a slow store: every read holds its media slot
        surge = [asyncio.create_task(fetch(c, auth, aid, grants[i // 3])) for i in range(16)]
        await asyncio.sleep(0.3)
        pools = dict(budgets._IN_FLIGHT)
        shed = await fetch(c, auth, aid, grants[5])
        during = await me_calls()
        still = sum(not t.done() for t in surge)
        done = await asyncio.gather(*surge)
        return before, during, pools, shed, still, done

    before, during, pools, shed, still, done = run(go)
    delta = _p95(during) - _p95(before)
    _measure("media_surge", {"pools_while_surging": pools, "seventeenth": [shed.status_code, shed.json().get("code")],
                             "me_p95_before_ms": round(_p95(before), 2), "me_p95_during_ms": round(_p95(during), 2),
                             "delta_ms": round(delta, 2), "surge_results": sorted({r.status_code for r in done})})
    assert pools["media"] == 16 and pools["protected"] == 0 and pools["priority"] == 0, pools
    assert shed.status_code == 503 and shed.json()["code"] == "overloaded"
    assert still == 16 and [r.status_code for r in done] == [200] * 16 and delta <= 20


# ------------------------------------------------------------------------- real provider: 2 tiny reads only
@pytest.mark.skipif(os.environ.get("T16_REAL_STORAGE") != "1", reason="real provider use only on request (D-56)")
def test_real_provider_two_reads():
    """Two raw reads of P1's 64 KB test objects (no write): the provider's own get time for Q-7."""
    paths = [r["path"] for r in json.loads(P1_MEASURE.read_text())["real_provider"]["rows"]][:2]

    async def go():
        provider.use(provider.Emergent())
        out = []
        for p in paths:
            t0 = time.perf_counter()
            raw = await provider.current().get(p)
            out.append({"bytes": len(raw), "ms": round((time.perf_counter() - t0) * 1000, 1)})
        provider.use(None)
        return out

    out = asyncio.run(go())
    assert [o["bytes"] for o in out] == [64 * KB + 16] * 2
    _measure("real_provider_reads", {"reads": out, "objects": "P1 tribe/test/a 64 KB (no new writes)"})
