"""Tribe 18 P3a · CS-024 close an account: request, grace, cancel (REQ-111/112, D-65). Fake store and fake mail sink."""
import asyncio
import json
from datetime import timedelta
from pathlib import Path

import pytest

from modules import policy
from modules.identity import deletion
from modules.identity.tests.support import code_from, ident  # noqa: F401
from modules.platform_events.consumer import LINES
from modules.platform_flags import cli as flags_cli
from tests.test_t16_p1_uploads import bulk, stor  # noqa: F401
from tests.test_t16_p2_reads import grant, rd  # noqa: F401
from tests.test_t17_p1_policy_profile import ME, me_id, prof, signed_in  # noqa: F401
from tests.test_t17_p3_avatar import av  # noqa: F401
from tests.test_t18_p1_blocks import B, CARD, MEDIA, bl, campus_world, member, run  # noqa: F401

DEL = "/api/v1/account/deletion"
MEASURE = Path(__file__).resolve().parents[2] / "docs/evidence/tribe/phase-018/P3a/measure.json"


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


@pytest.fixture()
def de(bl):
    db, sink, fake = bl
    for f in ("identity.erasure", "relationships.mutes"):
        flags_cli.set_rule(db, f, "environment", "preview", True, "tests", "on in preview")
    yield db, sink, fake


def _later(monkeypatch, delta):
    real = deletion.clock
    monkeypatch.setattr(deletion, "clock", lambda: real() + delta)


def _events(db, acc, type_):
    doc = db[deletion.DELETIONS].find_one({"_id": acc}) or {}
    return [e for e in doc.get("pending_events", []) if e["type"] == type_] + \
        list(db.events_outbox.find({"entity_id": acc, "type": type_}))


def test_the_erasure_code_is_purpose_bound_and_proof_is_required(de, monkeypatch):
    db, sink, fake = de

    async def go(c):
        email = "t18del1@example.com"
        a = await signed_in(c, sink, email)
        _later(monkeypatch, timedelta(minutes=11))  # this session's sign-in is no longer fresh: a code is needed
        out = {"no_proof": await c.post(DEL, headers=a, json={})}
        out["code_sent"] = await c.post(f"{DEL}/code", headers=a)
        mail = sink[-1]
        code = code_from(mail)
        out["as_sign_in"] = await c.post("/api/v1/auth/email/verify", json={"email": email, "code": code},
                                         headers={"x-forwarded-for": "9.9.9.9"})
        await c.post("/api/v1/auth/email/request", json={"email": email}, headers={"x-forwarded-for": "9.9.9.9"})
        sign_in_code = code_from(sink[-1])
        out["sign_in_code_for_erasure"] = await c.post(DEL, headers=a, json={"code": sign_in_code})
        out["wrong"] = await c.post(DEL, headers=a, json={"code": "000000" if code != "000000" else "111111"})
        out["ok"] = await c.post(DEL, headers=a, json={"code": code})
        out["code_again"] = await c.post(DEL, headers=a, json={"code": code})  # single use; pending already
        return out, mail
    out, mail = run(go)
    assert out["no_proof"].status_code == 403 and out["no_proof"].json()["code"] == "erasure_proof_required"
    assert out["code_sent"].status_code == 200 and "delete your account" in mail["subject"]
    assert out["as_sign_in"].status_code == 400  # REQ-111: an erasure code can never sign anyone in
    assert out["sign_in_code_for_erasure"].status_code == 400  # and a sign-in code is not an erasure proof
    assert out["wrong"].status_code == 400
    assert out["ok"].status_code == 200 and out["ok"].json()["state"] == "pending"
    assert out["code_again"].status_code == 400  # the code was spent


def test_request_ends_other_sessions_keeps_this_one_grace_is_14_days_and_sign_in_never_cancels(de):
    db, sink, fake = de

    async def go(c):
        email = "t18del2@example.com"
        a1 = await signed_in(c, sink, email)
        a2 = await signed_in(c, sink, email, ip="8.8.8.8")
        acc = await me_id(c, a1)
        r = await c.post(DEL, headers=a1, json={})  # a sign-in under 10 minutes old on this session is the proof
        again = await c.post(DEL, headers=a1, json={})
        me1, me2 = (await c.get("/api/v1/auth/me", headers=a1)).status_code, (await c.get("/api/v1/auth/me", headers=a2)).status_code
        a3 = await signed_in(c, sink, email, ip="7.7.7.7")  # signing in during grace
        st3 = await c.get(DEL, headers=a3)
        return acc, r, again, me1, me2, st3
    acc, r, again, me1, me2, st3 = run(go)
    s = r.json()
    eff = s["effective_at"]
    assert s["state"] == "pending" and again.json() == s  # idempotent: the same pending request
    from datetime import datetime
    gap = datetime.fromisoformat(eff) - datetime.fromisoformat(s["requested_at"])
    assert gap == timedelta(days=14)
    assert me1 == 200 and me2 == 401  # every OTHER session ended; this one kept to cancel
    assert st3.status_code == 200 and st3.json()["state"] == "pending"  # sign-in shows it and never cancels it
    assert len(_events(db, acc, deletion.REQUESTED)) == 1  # one notice on request


def test_cancel_is_compare_and_set_and_only_during_grace(de, monkeypatch):
    db, sink, fake = de

    async def go(c):
        a = await signed_in(c, sink, "t18del3@example.com")
        acc = await me_id(c, a)
        rev = (await c.post(DEL, headers=a, json={})).json()["rev"]
        stale = await c.delete(f"{DEL}?rev={rev + 5}", headers=a)
        race = await asyncio.gather(*(c.delete(f"{DEL}?rev={rev}", headers=a) for _ in range(20)))
        after = await c.get(DEL, headers=a)
        rev2 = (await c.post(DEL, headers=a, json={})).json()["rev"]  # request again, then let grace run out
        _later(monkeypatch, timedelta(days=14, seconds=1))
        late = await c.delete(f"{DEL}?rev={rev2}", headers=a)
        return acc, stale, race, after, late
    acc, stale, race, after, late = run(go)
    assert stale.status_code == 409 and stale.json()["code"] == "deletion_conflict"
    codes = sorted(r.status_code for r in race)
    assert codes.count(200) == 1 and codes.count(409) == 19  # exactly one cancel wins
    assert after.json()["state"] == "cancelled"
    assert late.status_code == 409  # after effective_at the erase is due (P3b); cancel is refused
    assert len(_events(db, acc, deletion.CANCELLED)) == 1  # one notice on cancel
    assert len(_events(db, acc, deletion.REQUESTED)) == 2


def test_closing_matrix_every_surface_denies_then_cancel_restores(de):
    db, sink, fake = de

    async def go(c):
        a, a_id, a_h, a_av = await member(c, sink, "t18cla@example.com", "Ama")
        b, b_id, b_h, _ = await member(c, sink, "t18clb@example.com", "Ben")
        campus_world(a_id, b_id)
        items = [{"id": f"i{i}", "author_id": (a_id, b_id)[i % 2]} for i in range(10)]
        g_before = (await grant(c, b, a_av)).json()["read_grant"]

        async def surfaces():
            card = await c.get(CARD.format(a_h), headers=b)
            g = await grant(c, b, a_av)
            media = await c.get(MEDIA.format(a_av), headers={**b, "x-read-grant": g_before})
            prev = await c.get(ME + "/preview?as=campus", headers=a)
            feed = await policy.filter_candidates(b_id, items)
            blk = await c.post(B, headers=b, json={"handle": a_h})
            mut = await c.post("/api/v1/mutes", headers=b, json={"handle": a_h, "duration": "8h"})
            return card, g, media, prev, feed, blk, mut
        before = await surfaces()
        await c.delete(f"{B}/{a_h}", headers=b)
        await c.delete(f"/api/v1/mutes/{a_h}", headers=b)
        rev = (await c.post(DEL, headers=a, json={})).json()["rev"]
        during = await surfaces()
        unknown = await c.get(CARD.format("pf_" + "3" * 20), headers=b)
        me = await c.get(ME, headers=a)
        await c.delete(f"{DEL}?rev={rev}", headers=a)
        g_before = (await grant(c, b, a_av)).json()["read_grant"]
        await c.delete(f"{B}/{a_h}", headers=b)
        restored = (await c.get(CARD.format(a_h), headers=b)).status_code
        return before, during, unknown, me, restored, a_id, a_h
    before, during, unknown, me, restored, a_id, a_h = run(go)
    card, g, media, prev, feed, blk, mut = before
    assert card.status_code == 200 and g.status_code == 201 and media.status_code == 200
    assert any(i["author_id"] == a_id for i in feed) and blk.status_code == 200 and mut.status_code == 200
    card, g, media, prev, feed, blk, mut = during
    allows = (card.status_code != 404) + (g.status_code != 404) + (media.status_code != 404) + \
        bool(prev.json()["fields"]) + sum(i["author_id"] == a_id for i in feed) + \
        (blk.status_code != 404) + (mut.status_code != 404)
    assert allows == 0  # card, avatar grant, avatar media (pre-closing grant), preview, feed filter, block, mute
    assert card.content.replace(a_h.encode(), ("pf_" + "3" * 20).encode()) == unknown.content  # identical
    assert me.status_code == 200  # the member still sees their own profile (to cancel)
    assert restored == 200  # cancel restores visibility
    _measure("closing_matrix", {"surfaces": ["card", "avatar_grant", "avatar_media_pre_grant", "own_preview",
                                             "filter_candidates", "block_write", "mute_write"], "allows": allows,
                                "cancel_restores_card": restored == 200})


def test_the_two_notices_are_bilateral_and_follow_the_copy_rule():
    for t in (deletion.REQUESTED, deletion.CANCELLED):
        en, hi = LINES[t]
        assert en and hi and not en.endswith((".", "!")) and not hi.endswith(("।", "."))
