"""T11-A · JRN-4..6 / REQ-7..11, Q-3: shared cursor codec on the Devices list, live over HTTP (:8001)."""
import base64
import json
import random
import time

import httpx
import pytest

import devhelp as dh
from modules.identity import devices, sessions
from modules.platform_api import cursor as codec

API = dh.API
CREATED = []


@pytest.fixture(scope="module", autouse=True)
def _cleanup():
    yield
    dh.delete_accounts(CREATED)


def acct(label, devs):
    aid, ss = dh.make_account(f"t11c-{label}", devs)
    CREATED.append(aid)
    return aid, ss


def more_sessions(aid, n):
    async def f(d):
        from modules.identity import accounts
        email = (await d.identity_accounts.find_one({"_id": aid}))["email"]
        acc, _ = await accounts.resolve_or_create(d, "email_otp", email, email, True)
        assert acc.id == aid
        return [(await sessions.issue(d, acc, "web")).session_id for _ in range(n)]
    return dh.run(f)


def page(c, tok, cursor=None):
    return c.get(f"{API}/auth/devices", params={"cursor": cursor} if cursor else {}, headers=dh.auth(tok))


@pytest.fixture(scope="module")
def world():
    a, ssa = acct("a", ["ios"] * 120)
    b, ssb = acct("b", ["web"] * 3)
    b2, ssb2 = acct("b2", ["web"] * 3)
    return a, ssa, b, ssb, b2, ssb2


def test_paging_120_with_inserts_between_pages(world):
    a, ssa, *_ = world
    tok = ssa[0][1]
    existing = {s for s, _ in ssa}
    seen, cur, new = [], None, []
    with httpx.Client(timeout=30) as c:
        for i in range(5):
            r = page(c, tok, cur)
            assert r.status_code == 200, r.text[:200]
            seen += [d["id"] for d in r.json()["devices"]]
            cur = r.json()["next_cursor"]
            if i == 0:
                assert len(r.json()["devices"]) == 50 and cur.startswith("c1.")
            if i < 2:
                new += more_sessions(a, 3)  # inserts between pages
            if not cur:
                break
        assert len(seen) == len(set(seen)), "duplicates"
        assert existing <= set(seen), f"skipped {len(existing - set(seen))}"
        assert not (set(seen) & set(new)), "inserted rows displaced into later pages"
        first = page(c, tok).json()["devices"]
        assert set(new) <= {d["id"] for d in first}, "new rows on next first page"
    print(f"paged {len(seen)} (120 existing, 0 dup, 0 skipped); {len(new)} inserts appear on next first page")


def test_refusals_invalid_cursor(world):
    a, ssa, b, ssb, *_ = world
    ta, tb = ssa[0][1], ssb[0][1]
    with httpx.Client(timeout=30) as c:
        good = page(c, ta).json()["next_cursor"]
        pos = codec.open_cursor(good, devices.ROUTE, a, {})
        cases = {
            "tampered": good[:-3] + ("AAA" if good[-3:] != "AAA" else "BBB"),
            "other_actor": good,  # used by B
            "changed_filter": codec.seal(devices.ROUTE, a, {"device": "ios"}, pos),
            "other_route": codec.seal("identity.methods.list", a, {}, pos),
            "expired": codec.seal(devices.ROUTE, a, {}, pos, now=time.time() - 16 * 60),
            "garbage": "garbage!!",
        }
        for name, cur in cases.items():
            r = page(c, tb if name == "other_actor" else ta, cur)
            assert r.status_code == 400 and r.json()["code"] == "invalid_cursor", (name, r.status_code, r.text[:150])
            assert r.headers["content-type"].startswith("application/problem+json")
        # B re-signing A's position as B's own: valid cursor, but B still only ever sees B's rows (REQ-9)
        r = page(c, tb, codec.seal(devices.ROUTE, b, {}, pos))
        assert r.status_code == 200 and {d["id"] for d in r.json()["devices"]} <= {s for s, _ in ssb}
    print("400 invalid_cursor:", sorted(cases))


def _legacy(part, ts, sid):
    return base64.urlsafe_b64encode(json.dumps([part, ts, sid]).encode()).decode().rstrip("=")


def test_tribe9_cursor_accepted_own_rows_only(world):
    a, ssa, b, ssb, *_ = world
    ta, tb = ssa[0][1], ssb[0][1]
    with httpx.Client(timeout=30) as c:
        p1 = page(c, ta).json()["devices"]
        last = dh.session_doc(p1[-1]["id"])
        leg = _legacy("d", last["last_used_at"].replace(tzinfo=__import__("datetime").timezone.utc).isoformat(), last["_id"])
        r = page(c, ta, leg)
        assert r.status_code == 200, r.text[:200]
        ids = [d["id"] for d in r.json()["devices"]]
        assert ids and not (set(ids) & {d["id"] for d in p1}) and set(ids) <= {s for s, _ in ssa}
        rb = page(c, tb, leg)  # A's Tribe 9 cursor in B's hands: B's rows only
        assert rb.status_code == 200 and {d["id"] for d in rb.json()["devices"]} <= {s for s, _ in ssb}
    print("tribe9 cursor: A page2", len(ids), "rows (own); B gets", len(rb.json()["devices"]), "own rows")


def _mutations(good, a, b, pos, rng):
    out = []
    payload, mac = good[3:].split(".")
    body = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    for _ in range(200):  # random char flips
        s = list(good)
        i = rng.randrange(len(s))
        s[i] = rng.choice("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.=")
        out.append("".join(s))
    for _ in range(40):  # truncations / extensions
        out.append(good[: rng.randrange(len(good))])
        out.append(good + rng.choice(["A", "=", ".", "x" * rng.randrange(1, 900)]))
    for field, vals in {"a": [codec._digest(["actor", b]), "0" * 32], "r": ["x"], "x": [9_999_999_999],
                        "v": [2, 0], "f": [codec._digest({"a": 1})], "p": [["d", None, "zzzz"], ["n", None, ""], "x"]}.items():
        for v in vals:  # unsigned edits keeping the old MAC
            nb = dict(body, **{field: v})
            np = base64.urlsafe_b64encode(json.dumps(nb, separators=(",", ":")).encode()).decode().rstrip("=")
            out.append(f"c1.{np}.{mac}")
    for _ in range(60):  # Tribe 9 legacy-form forgeries pointing anywhere
        out.append(_legacy(rng.choice(["d", "n", "z"]), rng.choice([None, "2000-01-01T00:00:00+00:00", "bad"]),
                           rng.choice([pos[2], "", "{}", "$gt"])))
    out += ["", "c1.", "c1..", "c1.a.b.c", '{"$gt":""}', "%00", "null"]
    return out


def test_fuzz_mutated_cursors_never_widen(world):
    a, ssa, b, ssb, b2, ssb2 = world
    ta = ssa[0][1]
    rng = random.Random(1111)
    own = {b: {s for s, _ in ssb}, b2: {s for s, _ in ssb2}}
    toks = {b: ssb[0][1], b2: ssb2[0][1]}
    stats = {"400": 0, "200_own": 0, "widened": 0, "other": 0}
    with httpx.Client(timeout=30) as c:
        good = page(c, ta).json()["next_cursor"]
        pos = codec.open_cursor(good, devices.ROUTE, a, {})
        muts = _mutations(good, a, b, pos, rng)
        assert len(muts) >= 300
        for i, m in enumerate(muts):
            who = b if i % 2 else b2
            r = page(c, toks[who], m)
            if r.status_code == 400 and r.json().get("code") == "invalid_cursor":
                stats["400"] += 1
            elif r.status_code == 200:
                ids = {d["id"] for d in r.json()["devices"]}
                stats["200_own" if ids <= own[who] else "widened"] += 1
            else:
                stats["other"] += 1
                print("other", r.status_code, r.text[:100])
    print(f"fuzz {len(muts)} cursors:", stats)
    assert stats["widened"] == 0 and stats["other"] == 0, stats
