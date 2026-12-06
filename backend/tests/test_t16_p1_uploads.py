"""Tribe 16 P1 · CS-175 upload authority (REQ-62..REQ-69, JRN-52..JRN-55, Q-1, Q-2, Q-4, Q-6).

In-process app (identity + storage routers) under the real BudgetMiddleware and IdempotencyMiddleware, with the
fake object store for every bulk run (D-56). The few real puts are in `test_real_provider_sample`, which runs only
with `T16_REAL_STORAGE=1` (at most 3 objects of 64 KB under `tribe/test/`), so the full suite writes nothing to the
provider. Measurements go to /tmp/t16p1_measure.json for the evidence.
"""
import asyncio
import base64
import dataclasses
import hashlib
import json
import os
import re
import secrets
import statistics
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import pytest
from fastapi.exceptions import RequestValidationError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules.identity.tests.support import H, app as id_app, email_ticket, ident  # noqa: F401
from modules.platform_api import budgets
from modules.platform_api.budgets import BudgetMiddleware
from modules.platform_api.idempotency import IdempotencyMiddleware
from modules.platform_api.problems import validation_problem
from modules.platform_contracts import gate as events_gate
from modules.platform_contracts import lineage
from modules.platform_contracts.registry import REGISTRY
from modules.platform_events import producer, relay
from modules.platform_flags import cli as flags_cli
from modules.platform_storage import crypto, provider, uploads
from modules.platform_storage import purposes as purposes_mod
from modules.platform_storage import routes as storage_routes

UP = "/api/v1/storage/uploads"
MEASURE = Path("/tmp/t16p1_measure.json")
PATH_RE = re.compile(r"^tribe/test/a/ast_[0-9A-HJKMNP-TV-Z]{26}/1-[0-9a-f]{16}$")
KB, MB = 1024, 1024 * 1024


def _measure(key: str, value) -> None:
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str))


def jpeg(n: int) -> bytes:
    return (b"\xff\xd8\xff\xe0" + os.urandom(n))[:n]


def png(n: int) -> bytes:
    return (b"\x89PNG\r\n\x1a\n" + os.urandom(n))[:n]


def webp(n: int) -> bytes:
    return (b"RIFF" + (n - 8).to_bytes(4, "little") + b"WEBP" + os.urandom(n))[:n]


MAKERS = {"image/jpeg": jpeg, "image/png": png, "image/webp": webp}


@pytest.fixture()
def stor(ident, monkeypatch):
    db, sink, _ = ident
    flags_cli.set_rule(db, "platform.storage_uploads", "environment", "preview", True, "tests", "on in preview")
    fake = provider.Fake()
    provider.use(fake)
    monkeypatch.setattr(uploads, "PATH_ROOT", "tribe/test/a")  # D-56: storage test writes only under tribe/test/
    crypto.reset()
    budgets.reset()
    from modules.platform_storage import breaker
    breaker.BREAKER.reset()  # T16 P5: one breaker per process; each test starts closed
    yield db, sink, fake
    provider.use(None)
    crypto.reset()
    breaker.BREAKER.reset()


@pytest.fixture()
def bulk(monkeypatch):
    """Bulk runs: one actor makes hundreds of calls, so its rate bucket and the daily quota are lifted."""
    monkeypatch.setitem(budgets.CLASSES, "upload", dataclasses.replace(budgets.CLASSES["upload"], actor_rate=1e6,
                                                                        actor_burst=10**6, ip_rate=1e6, ip_burst=10**6))
    monkeypatch.setitem(budgets.CLASSES, "protected", dataclasses.replace(budgets.CLASSES["protected"],
                                                                           actor_rate=1e6, actor_burst=10**6))
    monkeypatch.setitem(purposes_mod.PURPOSES, "avatar", dataclasses.replace(purposes_mod.PURPOSES["avatar"],
                                                                              daily_quota=10**6))


def _app():
    a = id_app()
    a.include_router(storage_routes.router)
    a.add_exception_handler(RequestValidationError, validation_problem)
    return a


def run(fn):
    async def go():
        budgets.reset()
        stack = BudgetMiddleware(IdempotencyMiddleware(_app()))
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=stack), base_url="http://t", headers=H,
                                     timeout=60) as c:
            return await fn(c)
    return asyncio.run(go())


async def signed_in(c, sink, email, ip="9.9.9.9") -> dict:
    v = await email_ticket(c, sink, email, ip)
    r = await c.post("/api/v1/auth/session", json={"ticket": v["ticket"], "age_confirmed": True},
                     headers={"x-forwarded-for": ip})
    assert r.status_code == 200, r.text
    return {"authorization": f"Bearer {r.json()['access_token']}"}


async def reserve(c, auth, ctype="image/jpeg", size=2 * KB, purpose="avatar"):
    return await c.post(UP, json={"purpose": purpose, "content_type": ctype, "size": size}, headers=auth)


async def send(c, auth, rid, grant, body, ctype="image/jpeg", **extra):
    return await c.put(f"{UP}/{rid}", content=body, headers={**auth, "x-upload-grant": grant, "content-type": ctype,
                                                              **extra})


def problem(r, status, code):
    assert r.status_code == status, (r.status_code, r.text)
    assert r.headers["content-type"] == "application/problem+json"
    b = r.json()
    assert b["status"] == status and b.get("code") == code and b["title"], b
    return b


def _p95(xs):
    xs = sorted(xs)
    return xs[int(0.95 * (len(xs) - 1))]


def asset(db, rid):
    return db.storage_assets.find_one({"_id": rid})


# ------------------------------------------------------------------------------------------- JRN-52, REQ-62..66, 69
def test_jrn52_reserve_upload_pin_encrypted_unique_path_event(stor):
    db, sink, fake = stor
    body = jpeg(2 * MB)

    async def go(c):
        auth = await signed_in(c, sink, "j52@example.com")
        r = await reserve(c, auth, size=len(body))
        assert r.status_code == 201, r.text
        res = r.json()
        assert set(res) == {"upload_id", "upload_grant", "expires_at", "size", "content_type"}
        ttl = datetime.fromisoformat(res["expires_at"]) - datetime.now(timezone.utc)
        assert timedelta(minutes=9, seconds=50) < ttl <= timedelta(minutes=10)
        r = await send(c, auth, res["upload_id"], res["upload_grant"], body)
        assert r.status_code == 200, r.text
        out = r.json()
        assert out == {"upload_id": res["upload_id"], "status": "ready", "rev": 1, "size": len(body),
                       "sha256": hashlib.sha256(body).hexdigest()}
        assert "tribe/" not in r.text and "tribe/" not in json.dumps(res)  # REQ-62: no path ever leaves the API
        d = uploads.db()
        fence = await relay.acquire(d, "t16-p1", 30)
        stats = await relay.relay_once(d, fence)
        await relay.release(d, "t16-p1", fence)
        return res, stats

    res, stats = run(go)
    rid, grant = res["upload_id"], res["upload_grant"]
    a = asset(db, rid)
    p = a["pinned"]
    assert a["state"] == "ready" and a["rev"] == 1 and p["rev"] == 1 and p["size"] == len(body)
    assert p["sha256"] == hashlib.sha256(body).hexdigest() and p["content_type"] == "image/jpeg"
    assert PATH_RE.match(p["path"]) and [x["path"] for x in a["attempts"]] == [p["path"]] == fake.puts
    stored = fake.objects[p["path"]][0]
    assert stored != body and body[:64] not in stored and not stored.startswith(b"\xff\xd8")  # ciphertext only
    assert fake.objects[p["path"]][1] == "application/octet-stream"
    assert crypto.open_(stored, p["nonce"], p["wrapped_key"], p["kid"], rid, 1) == body
    # the event: in the asset's outbox, then moved by the T13 relay into events_outbox, IDs only
    assert "pending_events" not in a and stats["moved"] >= 1
    ev = db.events_outbox.find_one({"entity_id": rid})
    assert ev["type"] == "storage.asset_ready" and ev["rev"] == 1 and ev["source"] == "storage_assets"
    assert "todo" not in ev and set(ev) <= {"_id", "type", "entity_id", "rev", "at", "source", "moved_at", "fence", "todo"}
    # the grant: only its sha256 is stored; it is spent
    g = db.storage_grants.find_one({"_id": hashlib.sha256(grant.encode()).hexdigest()})
    assert g["state"] == "used" and grant not in json.dumps(list(db.storage_grants.find()), default=str)
    assert [x["kind"] for x in db.storage_audit.find({"asset_id": rid}).sort("at", 1)] == ["reserved", "pinned"]


# ------------------------------------------------------------------------------------------------- JRN-53, Q-1
def test_jrn53_q1_replayed_expired_post_finalize_and_raced_grants_200_attempts(stor, bulk):
    db, sink, fake = stor
    body = jpeg(4 * KB)

    async def go(c):
        alice, mallory = await signed_in(c, sink, "q1a@example.com"), await signed_in(c, sink, "q1m@example.com", "9.9.9.8")
        first = (await reserve(c, alice, size=len(body))).json()
        assert (await send(c, alice, first["upload_id"], first["upload_grant"], body)).status_code == 200
        outcomes = []
        for _ in range(80):  # replay after finalize
            outcomes.append(("replay", (await send(c, alice, first["upload_id"], first["upload_grant"], body)).status_code))
        for _ in range(40):  # expired, never used
            g = (await reserve(c, alice, size=len(body))).json()
            uploads_db = uploads.db()
            await uploads_db.storage_grants.update_one({"_id": uploads.grant_digest(g["upload_grant"])},
                                                       {"$set": {"expires_at": datetime.now(timezone.utc) - timedelta(seconds=1)}})
            outcomes.append(("expired", (await send(c, alice, g["upload_id"], g["upload_grant"], body)).status_code))
        for _ in range(30):  # someone else's grant
            g = (await reserve(c, alice, size=len(body))).json()
            outcomes.append(("foreign", (await send(c, mallory, g["upload_id"], g["upload_grant"], body)).status_code))
        for _ in range(25):  # two uses of one grant at the same moment: exactly one may store
            g = (await reserve(c, alice, size=len(body))).json()
            a, b = await asyncio.gather(send(c, alice, g["upload_id"], g["upload_grant"], body),
                                        send(c, alice, g["upload_id"], g["upload_grant"], body))
            ok = sorted([a.status_code, b.status_code])
            assert ok == [200, 409], ok
            outcomes.append(("race_second", 409))
            outcomes.append(("race_replay", (await send(c, alice, g["upload_id"], g["upload_grant"], body)).status_code))
        return first, outcomes

    first, outcomes = run(go)
    assert len(outcomes) == 200
    by = {}
    for kind, status in outcomes:
        by.setdefault(kind, {}).setdefault(status, 0)
        by[kind][status] += 1
    successes = sum(1 for _, s in outcomes if s < 300)
    assert successes == 0, by  # Q-1 Must 0
    assert by["replay"] == {409: 80} and by["expired"] == {403: 40} and by["foreign"] == {403: 30}
    a = asset(db, first["upload_id"])
    assert a["rev"] == 1 and len(a["attempts"]) == 1 and a["pinned"]["path"] == a["attempts"][0]["path"]  # unchanged
    assert len(fake.puts) == 1 + 25 == len(set(fake.puts))  # one store per granted upload; no path twice
    _measure("Q-1", {"attempts": len(outcomes), "successful_writes": successes, "by_kind_status": by,
                     "provider_puts": len(fake.puts), "pinned_rev_after": a["rev"]})


# --------------------------------------------------------------------------------------------- JRN-54, Q-2
def _spoofs() -> list[tuple[str, bytes, str]]:
    others = {
        "gif": b"GIF89a" + os.urandom(64), "pdf": b"%PDF-1.7\n" + os.urandom(64), "zip": b"PK\x03\x04" + os.urandom(64),
        "html": b"<!doctype html><script>alert(1)</script>", "svg": b"<svg xmlns='http://www.w3.org/2000/svg'/>",
        "elf": b"\x7fELF\x02\x01\x01" + os.urandom(64), "bmp": b"BM" + os.urandom(64),
        "mp4": b"\x00\x00\x00\x18ftypmp42" + os.urandom(64), "wav": b"RIFF\x24\x00\x00\x00WAVEfmt " + os.urandom(64),
        "random": os.urandom(80), "zeros": bytes(80), "text": b"just some text, not an image at all......",
        "jpeg_truncated_magic": b"\xff\xd8" + b"\x00" * 64, "png_bad_8th": b"\x89PNG\r\n\x1a\x00" + os.urandom(64),
        "webp_riff_only": b"RIFF\x10\x00\x00\x00WEBX" + os.urandom(64),
    }
    real = {"image/jpeg": jpeg(80), "image/png": png(80), "image/webp": webp(80)}
    out = []
    for declared in ("image/jpeg", "image/png", "image/webp"):
        out += [(declared, b, name) for name, b in others.items()]
        out += [(declared, b, f"real {t}") for t, b in real.items() if t != declared]
    return out[:50]  # 15 non-image shapes x 3 declared types + the other two real image types each (51), first 50


def test_jrn54_q2_magic_bytes_50_fixtures_and_clear_refusals(stor, bulk):
    db, sink, fake = stor
    spoofs = _spoofs()
    assert len(spoofs) == 50

    async def go(c):
        auth = await signed_in(c, sink, "q2@example.com")
        accepted, codes = [], {}
        for declared, b, name in spoofs:
            g = (await reserve(c, auth, ctype=declared, size=len(b))).json()
            r = await send(c, auth, g["upload_id"], g["upload_grant"], b, ctype=declared)
            if r.status_code < 300:
                accepted.append(name)
            codes[r.json().get("code")] = codes.get(r.json().get("code"), 0) + 1
            assert asset(db, g["upload_id"])["state"] == "reserved"
            # the refusal didn't spend the grant: the right bytes still go through with it
        good = jpeg(64)
        g = (await reserve(c, auth, size=len(good))).json()
        rows = {
            "type_not_allowed": problem(await reserve(c, auth, ctype="image/gif"), 415, "type_not_allowed"),
            "too_large": problem(await reserve(c, auth, size=5 * MB + 1), 413, "too_large"),
            "purpose_unknown": problem(await reserve(c, auth, purpose="banner"), 400, "purpose_unknown"),
            "validation": problem(await reserve(c, auth, size=0), 422, "validation_failed"),
            "header_type_mismatch": problem(await send(c, auth, g["upload_id"], g["upload_grant"], good,
                                                       ctype="image/png"), 415, "type_mismatch"),
            "short_body": problem(await send(c, auth, g["upload_id"], g["upload_grant"], good[:-1]), 400, "size_mismatch"),
            "long_body": problem(await send(c, auth, g["upload_id"], g["upload_grant"], good + b"x"), 400, "size_mismatch"),
            "over_budget_body": problem(await send(c, auth, g["upload_id"], g["upload_grant"], jpeg(5 * MB + 1)), 413,
                                        "body_too_large"),
            "missing_grant": problem(await c.put(f"{UP}/{g['upload_id']}", content=good,
                                                 headers={**auth, "content-type": "image/jpeg"}), 422, "validation_failed"),
            "wrong_grant": problem(await send(c, auth, g["upload_id"], "x" * 43, good), 403, "grant_invalid"),
        }
        assert asset(db, g["upload_id"])["state"] == "reserved"
        after = await send(c, auth, g["upload_id"], g["upload_grant"], good)  # still usable: nothing was spent
        return accepted, codes, rows, after

    accepted, codes, rows, after = run(go)
    assert accepted == [] and codes == {"type_mismatch": 50}, (accepted, codes)  # Q-2 Must 0
    assert after.status_code == 200
    assert db.storage_assets.count_documents({"state": "ready"}) == 1 and len(fake.puts) == 1  # only the good one
    _measure("Q-2", {"fixtures": len(spoofs), "accepted": len(accepted), "codes": codes,
                     "names": sorted({n for _, _, n in spoofs})})
    _measure("JRN-54", {k: {"status": v["status"], "code": v["code"]} for k, v in rows.items()})


def test_quota_flag_off_and_signed_out(stor):
    db, sink, _ = stor

    async def go(c):
        auth = await signed_in(c, sink, "quota@example.com")
        codes = [(await reserve(c, auth)).status_code for _ in range(20)]
        over = await reserve(c, auth)
        anon = await c.post(UP, json={"purpose": "avatar", "content_type": "image/jpeg", "size": 10})
        time.sleep(0.002)
        flags_cli.set_rule(db, "platform.storage_uploads", "environment", "preview", False, "tests", "off")
        from modules.platform_flags import store
        store.reset_cache()
        off_post = await reserve(c, auth)
        off_put = await c.put(f"{UP}/ast_X", content=b"x", headers={**auth, "x-upload-grant": "g"})
        return codes, over, anon, off_post, off_put

    codes, over, anon, off_post, off_put = run(go)
    assert codes == [201] * 20
    problem(over, 429, "storage_quota")  # T16 P4: the per-user cap code
    assert anon.status_code == 401
    for r in (off_post, off_put):
        assert r.status_code == 404 and r.json()["title"] == "Not Found"


# ------------------------------------------------------------------------------- REQ-66: retries, failure, no key
def test_put_retries_with_new_paths_then_releases_the_grant_on_failure(stor, monkeypatch):
    db, sink, fake = stor
    monkeypatch.setattr(uploads, "BACKOFF_BASE", 0.01)
    body = png(3 * KB)

    async def go(c):
        auth = await signed_in(c, sink, "retry@example.com")
        g1 = (await reserve(c, auth, ctype="image/png", size=len(body))).json()
        fake.fail_next = 2  # two ConnectTimeouts, then it stores
        ok = await send(c, auth, g1["upload_id"], g1["upload_grant"], body, ctype="image/png")
        g2 = (await reserve(c, auth, ctype="image/png", size=len(body))).json()
        fake.fail_next = 3  # every try fails
        down = await send(c, auth, g2["upload_id"], g2["upload_grant"], body, ctype="image/png")
        state_after_down = db.storage_grants.find_one({"_id": uploads.grant_digest(g2["upload_grant"])})["state"]
        again = await send(c, auth, g2["upload_id"], g2["upload_grant"], body, ctype="image/png")
        return g1, ok, g2, down, state_after_down, again

    g1, ok, g2, down, state_after_down, again = run(go)
    assert ok.status_code == 200
    a1 = asset(db, g1["upload_id"])
    assert len(a1["attempts"]) == 3 and a1["pinned"]["path"] == a1["attempts"][-1]["path"]
    b = problem(down, 503, "storage_unavailable")
    assert down.headers["retry-after"] == "2" and b
    assert state_after_down == "issued" and again.status_code == 200
    a2 = asset(db, g2["upload_id"])
    assert len(a2["attempts"]) == 4 and a2["rev"] == 1
    assert len(fake.puts) == len(set(fake.puts)) == 7  # REQ-62: never the same path twice


def test_no_master_key_refuses_and_stores_nothing(stor, monkeypatch):
    db, sink, fake = stor
    monkeypatch.delenv(crypto.KEY_NAME, raising=False)
    monkeypatch.setattr(crypto, "PREVIEW_FILE", Path("/nonexistent/storage_master.preview.env"))
    crypto.reset()
    body = jpeg(KB)

    async def go(c):
        auth = await signed_in(c, sink, "nokey@example.com")
        g = (await reserve(c, auth, size=len(body))).json()
        return g, await send(c, auth, g["upload_id"], g["upload_grant"], body)

    g, r = run(go)
    problem(r, 503, "storage_unavailable")
    assert fake.puts == [] and asset(db, g["upload_id"])["state"] == "reserved"


def test_master_key_loads_only_in_preview(monkeypatch):
    monkeypatch.delenv(crypto.KEY_NAME, raising=False)
    from modules.platform_flags import guard
    for env, loaded in (("preview", True), ("production", False), ("unknown", False)):
        monkeypatch.setattr(guard, "environment", lambda e=env: e)
        crypto.reset()
        assert (crypto.kid() is not None) is loaded, env
    monkeypatch.setenv(crypto.KEY_NAME, base64.b64encode(secrets.token_bytes(32)).decode())
    monkeypatch.setenv(crypto.KID_NAME, "prod-test")
    crypto.reset()
    assert crypto.kid() == "prod-test"  # the environment always wins, in every environment
    s = crypto.seal(b"abc", "ast_X", 1)
    with pytest.raises(Exception):
        crypto.open_(s.ciphertext, s.nonce, s.wrapped_key, s.kid, "ast_Y", 1)  # bound to the asset
    with pytest.raises(Exception):
        crypto.open_(s.ciphertext, s.nonce, s.wrapped_key, s.kid, "ast_X", 2)  # and to the revision
    crypto.reset()


def test_idempotent_send_replays_without_a_second_store(stor):
    db, sink, fake = stor
    body = webp(2 * KB)

    async def go(c):
        auth = await signed_in(c, sink, "idem@example.com")
        g = (await reserve(c, auth, ctype="image/webp", size=len(body))).json()
        k = {"idempotency-key": "t16-p1-idem-key-0001"}
        a = await send(c, auth, g["upload_id"], g["upload_grant"], body, ctype="image/webp", **k)
        b = await send(c, auth, g["upload_id"], g["upload_grant"], body, ctype="image/webp", **k)
        return a, b

    a, b = run(go)
    assert a.status_code == b.status_code == 200 and a.json() == b.json()
    assert b.headers.get("idempotent-replayed") == "true" and len(fake.puts) == 1


# --------------------------------------------------------------------------------------------------- Q-4
def test_q4_at_rest_sample_100_objects_are_ciphertext(stor, bulk):
    db, sink, fake = stor
    bodies = [MAKERS[t](n) for t, n in zip(["image/jpeg", "image/png", "image/webp"] * 34, range(512, 512 + 100 * 97, 97))][:100]

    async def go(c):
        auth = await signed_in(c, sink, "q4@example.com")
        ids = []
        for b in bodies:
            t = purposes_mod.sniff(b)
            g = (await reserve(c, auth, ctype=t, size=len(b))).json()
            assert (await send(c, auth, g["upload_id"], g["upload_grant"], b, ctype=t)).status_code == 200
            ids.append(g["upload_id"])
        return ids

    ids = run(go)
    readable = 0
    for rid, b in zip(ids, bodies):
        p = asset(db, rid)["pinned"]
        ct = fake.objects[p["path"]][0]
        if ct == b or b[:32] in ct or purposes_mod.sniff(ct[:16]) is not None:
            readable += 1
        assert crypto.open_(ct, p["nonce"], p["wrapped_key"], p["kid"], rid, 1) == b
        assert len(ct) == len(b) + 16  # AES-GCM tag only: no header, no plaintext
    keys = {asset(db, r)["pinned"]["wrapped_key"] for r in ids}
    assert readable == 0 and len(keys) == 100  # Q-4 Must 0; a fresh data key per object
    _measure("Q-4", {"sample": len(ids), "readable_as_plaintext": readable, "distinct_wrapped_keys": len(keys),
                     "store": "fake"})


@pytest.mark.skipif(os.environ.get("T16_REAL_STORAGE") != "1", reason="real provider writes are permanent (D-56): "
                    "run once on request with T16_REAL_STORAGE=1")
def test_real_provider_sample(stor):
    """At most 3 real objects of 64 KB under tribe/test/a: reserve + send + pin through the Emergent provider, then
    the stored object is read back raw from the provider: it is ciphertext and decrypts to the upload."""
    db, sink, _ = stor
    provider.use(provider.Emergent())
    bodies = [jpeg(64 * KB), png(64 * KB), webp(64 * KB)]

    async def go(c):
        auth = await signed_in(c, sink, "real@example.com")
        out = []
        for b in bodies:
            t = purposes_mod.sniff(b)
            t0 = time.perf_counter()
            g = (await reserve(c, auth, ctype=t, size=len(b))).json()
            r = await send(c, auth, g["upload_id"], g["upload_grant"], b, ctype=t)
            ms = (time.perf_counter() - t0) * 1000
            assert r.status_code == 200, r.text
            p = asset(db, g["upload_id"])["pinned"]
            raw = await provider.current().get(p["path"])
            out.append({"ms": round(ms, 1), "plaintext": raw == b or b[:32] in raw or purposes_mod.sniff(raw[:16]) is not None,
                        "decrypts": crypto.open_(raw, p["nonce"], p["wrapped_key"], p["kid"], g["upload_id"], 1) == b,
                        "path_ok": bool(PATH_RE.match(p["path"])), "path": p["path"]})
        return out

    out = run(go)
    assert all(o["decrypts"] and not o["plaintext"] and o["path_ok"] for o in out)
    _measure("real_provider", {"objects": len(out), "bytes_each": 64 * KB, "rows": out})


# --------------------------------------------------------------------------------------------------- Q-6
@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_q6_reserve_upload_pin_2mb_30_runs(stor, bulk):
    db, sink, fake = stor
    body = jpeg(2 * MB)

    async def go(c):
        auth = await signed_in(c, sink, "q6@example.com")
        ms = []
        for _ in range(30):
            t0 = time.perf_counter()
            g = (await reserve(c, auth, size=len(body))).json()
            r = await send(c, auth, g["upload_id"], g["upload_grant"], body)
            ms.append((time.perf_counter() - t0) * 1000)
            assert r.status_code == 200
        return ms

    ms = run(go)
    p95 = _p95(ms)
    _measure("Q-6", {"runs": 30, "p50_ms": round(statistics.median(ms), 1), "p95_ms": round(p95, 1),
                     "max_ms": round(max(ms), 1), "store": "fake (no provider time)", "samples_ms": [round(x, 1) for x in ms]})
    assert p95 < 3000  # Must 3000 (the provider's own 5 MB put p95 from P0 is added in the evidence)


# --------------------------------------------------------------------------------------------- JRN-55, REQ-68
def _sign_in_calls(c, sink, tag, n):
    async def go():
        ms = []
        for i in range(n // 2):
            email, ip = f"j55-{tag}-{i}@example.com", f"10.55.{len(tag)}.{i + 1}"
            t = time.perf_counter()
            assert (await c.post("/api/v1/auth/email/request", json={"email": email},
                                 headers={"x-forwarded-for": ip})).status_code == 200
            ms.append((time.perf_counter() - t) * 1000)
            code = re.search(r"<strong>(\d{6})</strong>", sink[-1]["html"]).group(1)
            t = time.perf_counter()
            assert (await c.post("/api/v1/auth/email/verify", json={"email": email, "code": code},
                                 headers={"x-forwarded-for": ip})).status_code == 200
            ms.append((time.perf_counter() - t) * 1000)
        return ms
    return go()


@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_jrn55_slow_uploads_use_their_own_budget_and_sign_in_p95_holds(stor, bulk):
    db, sink, fake = stor
    size, chunk, pause = 2 * MB, 64 * KB, 0.25  # 32 chunks: about 8 s per upload, far past the 5 s T11 body deadline
    body = jpeg(size)

    async def dribble():
        for i in range(0, size, chunk):
            await asyncio.sleep(pause)
            yield body[i:i + chunk]

    async def go(c):
        auth = await signed_in(c, sink, "j55@example.com")
        before = await _sign_in_calls(c, sink, "before", 100)
        grants = [(await reserve(c, auth, size=size)).json() for _ in range(9)]
        slow = [asyncio.create_task(c.put(f"{UP}/{g['upload_id']}", content=dribble(), headers={
            **auth, "x-upload-grant": g["upload_grant"], "content-type": "image/jpeg", "content-length": str(size)}))
            for g in grants[:8]]
        await asyncio.sleep(0.5)
        pools = dict(budgets._IN_FLIGHT)
        shed = await send(c, auth, grants[8]["upload_id"], grants[8]["upload_grant"], body)  # the 9th: pool full
        during = await _sign_in_calls(c, sink, "during", 100)
        still_slow = sum(not t.done() for t in slow)
        done = await asyncio.gather(*slow)
        return before, during, pools, shed, still_slow, done

    before, during, pools, shed, still_slow, done = run(go)
    delta = _p95(during) - _p95(before)
    _measure("JRN-55", {"calls": [len(before), len(during)], "p95_before_ms": round(_p95(before), 2),
                        "p95_during_ms": round(_p95(during), 2), "delta_ms": round(delta, 2),
                        "pools_while_slow": pools, "ninth_upload": [shed.status_code, shed.json().get("code")],
                        "slow_uploads_still_running_after_sign_ins": still_slow,
                        "slow_upload_results": [r.status_code for r in done]})
    assert pools["upload"] == 8 and pools["priority"] == 0 and pools["protected"] == 0, pools
    problem(shed, 503, "overloaded")
    assert still_slow == 8  # the sign-ins ran entirely while every upload slot was busy
    assert [r.status_code for r in done] == [200] * 8  # a body past 5 s is fine on its own budget
    assert len(before) == len(during) == 100 and delta <= 20  # sign-in p95 unaffected (Must +20 ms, as Q-8)


# ---------------------------------------------------------------------------------------- REQ-69 and the gates
def test_event_registered_and_gates_green():
    c = REGISTRY["storage.asset_ready"]
    assert c.data_class == "ids_only" and c.producer == "platform_storage" and "storage.asset_ready" in producer.TYPES
    assert "storage_assets" in relay.SOURCES
    assert events_gate.findings() == [] and lineage.direct_access() == []
