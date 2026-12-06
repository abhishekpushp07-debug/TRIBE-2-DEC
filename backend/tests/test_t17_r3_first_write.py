"""T17-R3: a new account (no profile record yet, profile_rev 0) can set its first photo, through the same first-write
upsert as PATCH. Fake store only (D-56)."""
import asyncio

from modules.profile import store
from tests.test_t17_p1_policy_profile import ME, me_id, prof, signed_in  # noqa: F401
from tests.test_t17_p3_avatar import AV, av, image, read_avatar, run, upload  # noqa: F401
from tests.test_t16_p2_reads import rd  # noqa: F401
from tests.test_t16_p1_uploads import bulk, stor  # noqa: F401
from modules.identity.tests.support import ident  # noqa: F401


def _record(db, auth_id):
    return db[store.PROFILES].find_one({"_id": auth_id})


def test_a_fresh_account_sets_its_first_photo(av):
    db, sink, fake = av

    async def go(c):
        auth = await signed_in(c, sink, "r3first@example.com")
        me = (await c.get(ME, headers=auth)).json()
        uid = await upload(c, auth, image(size=(120, 90)))
        r = await c.post(AV, headers=auth, json={"upload_id": uid, "profile_rev": me["profile_rev"]})
        aid = (r.json().get("fields", {}).get("avatar") or {}).get("value", {}) or {}
        return me, r, await me_id(c, auth), await read_avatar(c, auth, aid.get("asset_id"))
    me, r, acc, (st, body) = run(go)
    assert me["profile_rev"] == 0 and me["handle"] is None
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["profile_rev"] == 1 and out["policy_epoch"] == 1 and out["handle"].startswith("pf_")
    assert out["fields"]["avatar"]["audience"] == "campus" and st == 200 and body
    defaults = store.view(None)["fields"]
    assert {f: v for f, v in out["fields"].items() if f != "avatar"} == {f: v for f, v in defaults.items() if f != "avatar"}
    doc = _record(db, acc)
    assert doc["created_at"] and doc["profile_rev"] == 1
    assert db.events_outbox.count_documents({"entity_id": acc, "type": "profile.changed"}) + \
        len(doc.get("pending_events") or []) == 1  # IDs-only profile.changed, once


def test_concurrent_first_photo_and_first_patch_exactly_one_wins(av, monkeypatch):
    """Rounds 0-2 race freely. Rounds 3-5 hold both requests until each has read "no record" (rev 0), so both reach
    the first-write upsert: one creates the record, the other loses on the unique `_id` or the filter."""
    db, sink, fake = av
    real_get, gate = store.get, {"n": 0, "ev": None}

    async def held_get(d, account_id):
        doc = await real_get(d, account_id)
        if gate["ev"] is not None and gate["n"] < 2:
            gate["n"] += 1
            if gate["n"] == 2:
                gate["ev"].set()
            await asyncio.wait_for(gate["ev"].wait(), 10)
        return doc
    monkeypatch.setattr(store, "get", held_get)
    real_commit, commits = store.commit, []

    async def counted(*a, **kw):  # T21 P3: commit also takes `narrowed`
        ok = await real_commit(*a, **kw)
        commits.append(ok)
        return ok
    monkeypatch.setattr(store, "commit", counted)

    async def go(c):
        out = []
        for i in range(6):
            gate.update(n=0, ev=asyncio.Event() if i >= 3 else None)
            auth = await signed_in(c, sink, f"r3race{i}@example.com")
            uid = await upload(c, auth, image(size=(64, 64), seed=i))
            gate["n"] = 0
            commits.clear()
            photo, text = await asyncio.gather(
                c.post(AV, headers=auth, json={"upload_id": uid, "profile_rev": 0}),
                c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {"display_name": {"value": f"R{i}"}}}))
            gate["ev"] = None
            out.append((photo, text, list(commits), (await c.get(ME, headers=auth)).json(), await me_id(c, auth)))
        return out
    rounds = run(go)
    for i, (photo, text, cs, me, acc) in enumerate(rounds):
        if i >= 3:  # both reached the first-write upsert; exactly one committed
            assert sorted(cs) == [False, True], cs
        codes = sorted([photo.status_code, text.status_code])
        assert codes == [200, 409], (photo.text, text.text)
        loser = photo if photo.status_code == 409 else text
        assert loser.json()["code"] == "profile_conflict" and loser.json()["profile_rev"] == 1
        assert me["profile_rev"] == 1  # one write committed, the other wrote nothing
        assert (me["fields"]["avatar"]["value"] is not None) == (photo.status_code == 200)
        assert (me["fields"]["display_name"]["value"] is not None) == (text.status_code == 200)
        served = list(db.storage_assets.find({"owner": acc, "variant": "served"}, {"state": 1}))
        live = [a for a in served if a["state"] != "revoked"]
        assert len(live) == (1 if photo.status_code == 200 else 0)  # a losing photo's variant is revoked


def test_remove_on_a_fresh_account_is_a_clean_no_op(av):
    db, sink, fake = av

    async def go(c):
        auth = await signed_in(c, sink, "r3rm@example.com")
        ok = await c.delete(f"{AV}?profile_rev=0", headers=auth)
        stale = await c.delete(f"{AV}?profile_rev=4", headers=auth)
        return ok, stale, await me_id(c, auth)
    ok, stale, acc = run(go)
    assert ok.status_code == 200, ok.text
    assert ok.json()["profile_rev"] == 0 and ok.json()["fields"]["avatar"]["value"] is None
    assert _record(db, acc) is None  # nothing written, no record created
    assert stale.status_code == 409 and stale.json()["code"] == "profile_conflict" and stale.json()["profile_rev"] == 0


def test_restriction_settle_leaves_a_row_the_live_consumer_already_finished(ident):
    """T17-R3, found by the R2 suite run: `restrictions.settle` raced the live consumer. A row whose todo the consumer
    had already dropped made the settle pipeline fail ($size of a missing todo). It now filters on the todo, as
    consumer._done does, and leaves such a row alone."""
    from datetime import datetime, timezone
    from modules.platform_events import restrictions
    from modules.platform_events.producer import event_id
    db, _, _ = ident
    acc, eid, now = "acc_R3SETTLERACE0000000000000", event_id(), datetime.now(timezone.utc)
    db.events_outbox.insert_one({"_id": eid, "type": "profile.changed", "entity_id": acc, "rev": 1, "at": now})
    db[store.PROFILES].insert_one({"_id": acc, "pending_events": [{"event_id": eid, "type": "profile.changed",
                                                                   "rev": 1, "at": now}]})
    out = restrictions.settle(db, acc, now)
    assert out["settled"] == 1 and "todo" not in db.events_outbox.find_one({"_id": eid})
    assert db.events_receipts.find_one({"event_id": eid})["reason"] == "restricted"
