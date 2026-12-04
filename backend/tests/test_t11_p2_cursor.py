"""Tribe 11 P2 · CS-158 shared cursor codec (REQ-7-11, JRN-4-6, Q-3)."""
import base64
import json
import random
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.identity import devices  # noqa: E402
from modules.identity.tests.support import MEASURE_DIR, ident  # noqa: E402,F401
from modules.platform_api import cursor as codec  # noqa: E402
from tests.test_t11_p1_idempotency import _auth, _run, _signed_in, idempotency_db  # noqa: E402

DEV = "/api/v1/auth/devices"


def _legacy(part, ts, sid):  # the Tribe 9 format, byte for byte
    return base64.urlsafe_b64encode(json.dumps([part, ts, sid]).encode()).decode().rstrip("=")


async def _seed(d, account_id, prefix, n, base, dated=True):
    docs = [{"_id": f"ses_{prefix}{i:04d}", "account_id": account_id, "revoked_at": None, "device": "ios",
             "created_at": base, **({"last_used_at": base - timedelta(minutes=i // 3)} if dated else {})}
            for i in range(n)]  # i // 3: equal timestamps, so the _id tie-break is exercised
    await d.identity_sessions.insert_many(docs)
    return [x["_id"] for x in docs]


async def _page_all(c, s, cursor=None, between=None):
    ids, n = [], 0
    while True:
        r = await c.get(DEV, params={"limit": 50, **({"cursor": cursor} if cursor else {})}, headers=_auth(s))
        assert r.status_code == 200, r.text
        body = r.json()
        ids += [x["id"] for x in body["devices"]]
        cursor, n = body["next_cursor"], n + 1
        if not cursor:
            return ids, n
        if between:
            await between(n)


def test_codec_round_trip_and_every_binding(monkeypatch):
    monkeypatch.setenv("IDENTITY_TOKEN_PEPPER", "x" * 64)
    t = codec.seal("r", "acct_A", {"f": 1}, ["d", None, "s1"])
    assert t.startswith("c1.") and codec.open_cursor(t, "r", "acct_A", {"f": 1}) == ["d", None, "s1"]
    for args in (("r2", "acct_A", {"f": 1}), ("r", "acct_B", {"f": 1}), ("r", "acct_A", {"f": 2})):
        try:
            codec.open_cursor(t, *args)
            raise AssertionError(args)
        except codec.InvalidCursor:
            pass
    old = codec.seal("r", "acct_A", {}, [], now=time.time() - 15 * 60)
    try:
        codec.open_cursor(old, "r", "acct_A", {})
        raise AssertionError("expired accepted")
    except codec.InvalidCursor as e:
        assert str(e) == "expired"


def test_jrn4_inserts_between_pages_no_duplicates_no_skips(ident):  # noqa: F811
    _db, sink, _ = ident

    async def f(c):
        s = await _signed_in(c, sink, "p2-jrn4@example.com")
        d = idempotency_db(_db)
        acc = (await d.identity_sessions.find_one({"_id": s["session_id"]}))["account_id"]
        base = datetime.now(timezone.utc) - timedelta(hours=1)
        existing = [s["session_id"], *await _seed(d, acc, "OLD", 110, base), *await _seed(d, acc, "UND", 9, base, False)]
        added = []

        async def between(n):
            new = await _seed(d, acc, f"NEW{n}", 5, datetime.now(timezone.utc) + timedelta(minutes=n))
            added.extend(new)
        ids, pages = await _page_all(c, s, between=between)
        first = (await c.get(DEV, params={"limit": 50}, headers=_auth(s))).json()["devices"]
        return existing, added, ids, pages, [x["id"] for x in first]
    existing, added, ids, pages, first = _run(f)
    assert len(existing) == 120 and pages == 3
    assert len(ids) == len(set(ids)) and set(existing) <= set(ids)  # no duplicates, no skipped existing rows
    assert set(ids) - set(existing) == set()  # sessions added mid-walk are not mixed into later pages
    assert set(added) <= set(first)  # they show on the next first-page load
    (MEASURE_DIR / "t11_jrn4.json").write_text(json.dumps({"existing": 120, "pages": pages, "returned": len(ids),
                                                           "duplicates": len(ids) - len(set(ids)),
                                                           "skipped": len(set(existing) - set(ids)),
                                                           "inserted_between": len(added),
                                                           "inserted_on_next_first_page": len(set(added) & set(first))}))


def test_jrn5_jrn6_q3_fuzzed_foreign_expired_and_legacy_cursors_never_widen(ident, monkeypatch):  # noqa: F811
    _db, sink, _ = ident
    rnd = random.Random(1158)

    async def f(c):
        a = await _signed_in(c, sink, "p2-a@example.com")
        b = await _signed_in(c, sink, "p2-b@example.com")
        d = idempotency_db(_db)
        acc_a = (await d.identity_sessions.find_one({"_id": a["session_id"]}))["account_id"]
        acc_b = (await d.identity_sessions.find_one({"_id": b["session_id"]}))["account_id"]
        base = datetime.now(timezone.utc) - timedelta(hours=1)
        mine = {a["session_id"], *await _seed(d, acc_a, "AAA", 60, base)}
        theirs = [b["session_id"], *await _seed(d, acc_b, "BBB", 60, base)]
        good = (await c.get(DEV, params={"limit": 50}, headers=_auth(a))).json()["next_cursor"]
        bpos = [["d", (base - timedelta(minutes=i)).isoformat(), sid] for i, sid in enumerate(theirs)]
        cases = []
        for i in range(1000):
            k = i % 10
            if k == 0:  # flip one character
                j = rnd.randrange(len(good))
                cases.append(("tamper", good[:j] + rnd.choice([ch for ch in "AbZ9_-." if ch != good[j]]) + good[j + 1:]))
            elif k == 1:
                cases.append(("truncate", good[: rnd.randrange(1, len(good))]))
            elif k == 2:  # A's cursor sent by B
                cases.append(("other_actor", good))
            elif k == 3:
                cases.append(("other_route", codec.seal("identity.methods.list", acc_a, {}, rnd.choice(bpos))))
            elif k == 4:
                cases.append(("other_filter", codec.seal(devices.ROUTE, acc_a, {"device": "ios"}, rnd.choice(bpos))))
            elif k == 5:
                cases.append(("expired", codec.seal(devices.ROUTE, acc_a, {}, rnd.choice(bpos),
                                                    now=time.time() - 16 * 60)))
            elif k == 6:  # B's own valid cursor position, re-signed by a guessed key
                body = codec._b64(json.dumps({"v": 1, "r": devices.ROUTE, "f": codec._digest({}),
                                              "a": codec._digest(["actor", acc_a]), "p": rnd.choice(bpos),
                                              "x": int(time.time()) + 600}).encode())
                cases.append(("forged", f"c1.{body}.{codec._b64(rnd.randbytes(32))}"))
            elif k == 7:  # Tribe 9 format aimed at B's rows: accepted, but re-scoped to A
                cases.append(("legacy_foreign", _legacy(*rnd.choice(bpos))))
            elif k == 8:
                cases.append(("garbage", codec._b64(rnd.randbytes(rnd.randrange(1, 300)))))
            else:  # claims to be B's actor: re-sealed for B, sent by A
                cases.append(("other_actor_sealed", codec.seal(devices.ROUTE, acc_b, {}, rnd.choice(bpos))))
        out = []
        for kind, cur in cases:
            who = b if kind == "other_actor" else a
            r = await c.get(DEV, params={"limit": 50, "cursor": cur}, headers=_auth(who))
            got = {x["id"] for x in r.json().get("devices", [])} if r.status_code == 200 else set()
            scope = mine if who is a else set(theirs)
            out.append((kind, r.status_code, r.json().get("code"), len(got - scope), len(got & set(theirs)) if who is a else 0))
        legacy_ok = await c.get(DEV, params={"limit": 50, "cursor": _legacy("d", base.isoformat(), "ses_AAA0010")},
                                headers=_auth(a))
        monkeypatch.setattr(devices, "LEGACY_UNTIL", datetime.now(timezone.utc) - timedelta(seconds=1))
        legacy_late = await c.get(DEV, params={"limit": 50, "cursor": _legacy("d", base.isoformat(), "ses_AAA0010")},
                                  headers=_auth(a))
        return out, legacy_ok, legacy_late, mine
    out, legacy_ok, legacy_late, mine = _run(f)
    widened = sum(w + x for _, _, _, w, x in out)
    assert widened == 0  # Q-3
    for kind, status, code, _, _ in out:
        if kind == "legacy_foreign":
            assert status == 200, kind
        else:
            assert (status, code) == (400, "invalid_cursor"), (kind, status, code)
    assert legacy_ok.status_code == 200 and {x["id"] for x in legacy_ok.json()["devices"]} <= mine  # JRN-6
    assert legacy_late.status_code == 400 and legacy_late.json()["code"] == "invalid_cursor"
    kinds = {}
    for kind, status, *_ in out:
        kinds.setdefault(kind, {}).setdefault(str(status), 0)
        kinds[kind][str(status)] += 1
    (MEASURE_DIR / "t11_q3.json").write_text(json.dumps({"cursors": len(out), "widened_items": widened, "by_kind": kinds}))
