"""Tribe 18 P3b-3 · CS-024: the distinct `erased` fact, dominance drills (Q-5) and `ops identity erasure` (D-65).

Every drill runs after a completed erase. Fake store, fake mail sink, fake provider: 0 real codes, 0 real storage
writes, 0 real sends."""
import json
import statistics
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

import pytest

from modules import policy
from modules.identity import erasure
from modules.identity import ops as erasure_ops
from modules.identity import routes as identity_routes
from modules.platform_contracts import projection
from modules.platform_events import consumer
from modules.platform_storage.uploads import ASSETS
from modules.policy import providers
from modules.profile import store as profiles
from tests.test_t13_p2_consumer import Fake, arun, move_and_consume
from tests.test_t14_p1_replay import apply, inspect, missed, plan
from tests.test_t16_p1_uploads import bulk, stor  # noqa: F401
from tests.test_t16_p2_reads import rd  # noqa: F401
from tests.test_t17_p1_policy_profile import ME, me_id, prof, signed_in  # noqa: F401
from tests.test_t17_p3_avatar import av  # noqa: F401
from tests.test_t18_p1_blocks import CARD, _same_404, bl, run, surfaces  # noqa: F401
from tests.test_t18_p3a_deletion import DEL, de  # noqa: F401
from tests.test_t18_p3b1_erasure import _due, _world, er  # noqa: F401
from modules.identity.tests.support import ident  # noqa: F401

MEASURE = Path(__file__).resolve().parents[2] / "docs/evidence/tribe/phase-018/P3b-3/measure.json"
NOW = lambda: datetime.now(timezone.utc)  # noqa: E731
UNKNOWN = "pf_" + "0" * 20


def _measure(key, value):
    MEASURE.parent.mkdir(parents=True, exist_ok=True)
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str) + "\n")


def _erased(db, sink, tag):
    """A completed erase of X, with the pre-erase documents kept aside (what a stale replica would hold)."""
    async def go(c):
        a1, a2, x, x_h, b, y = await _world(c, sink, tag)
        aid = db.profile_records.find_one({"_id": x})["fields"]["avatar"]["value"]
        old = {"profile": db.profile_records.find_one({"_id": x}),
               "assets": list(db[ASSETS].find({"owner": x})),
               "account": db.identity_accounts.find_one({"_id": x}),
               "sessions": list(db.identity_sessions.find({"account_id": x})),
               "tokens": list(db.identity_tokens.find({"account_id": x}))}
        _due(db, x)
        r = await erasure.run_pass(identity_routes.db())
        assert r["erased"] == [x]
        return {"a1": a1, "x": x, "x_h": x_h, "b": b, "y": y, "aid": aid, "old": old}
    w = run(go)
    assert db[erasure.CASES].find_one({"_id": w["x"]})["stage"] == 8
    return w


# ------------------------------------------------------------------------------------------------ the fact
def test_lifecycle_reports_erased_and_decide_denies_it_and_an_erased_viewer_is_nobody(er):
    db, sink, fake = er
    w = _erased(db, sink, "f")

    async def go(c):
        p = providers.current()
        return (await providers.owner_facts(w["x"], p), await providers.viewer(w["x"], w["y"], p=p),
                await p.lifecycle.closing_among({w["x"], w["y"]}))
    facts, who, among = run(go)
    assert facts.erased and facts.closing and facts.campus_id is None and not facts.public_eligible
    assert who == policy.Viewer(client="current")  # an erased viewer gets nobody's rights
    assert among == frozenset({w["x"]})
    subj = profiles.subject(w["old"]["profile"], facts)  # even the restored pre-erase document
    assert subj.state == "erased"
    assert not any(policy.decide(policy.Viewer(w["y"]), subj, f).allow for f in profiles.FIELDS)
    assert not any(policy.decide(policy.Viewer(w["x"]), subj, f).allow for f in profiles.FIELDS)


# ------------------------------------------------------------------------------------------------ Q-5 (a)
def test_q5a_replay_of_the_erased_accounts_old_events_has_zero_effects(er, monkeypatch):
    db, sink, _ = er
    w = _erased(db, sink, "a")
    send = Fake(monkeypatch)
    monkeypatch.setattr(consumer, "PREVIEW_SENDS_PER_HOUR", 10**9)
    missed(db, [w["x"]], at=NOW() - timedelta(hours=2))  # dated before the watermark
    missed(db, [w["x"]], at=NOW())  # dated after it: only the erase register covers it
    dry = plan()
    assert dry["counts"].get("restricted") == 2 and dry["counts"].get("would_apply", 0) == 0
    inspect(dry["_id"])
    out = apply(dry["_id"])
    assert send.sent == [] and out["results"].get("applied", 0) == 0
    _measure("Q-5a", {"replayed": 2, "dry_run": dry["counts"], "apply": out["results"], "sends": len(send.sent)})


# ------------------------------------------------------------------------------------------------ Q-5 (b)
def test_q5b_delayed_events_send_no_notice_and_never_widen_the_projection(er, monkeypatch):
    db, sink, _ = er
    w = _erased(db, sink, "b")
    x = w["x"]
    send = Fake(monkeypatch)
    monkeypatch.setattr(consumer, "PREVIEW_SENDS_PER_HOUR", 10**9)
    before = db.contracts_proj_security_state.find_one({"_id": x})
    missed(db, [x], todo=True, at=NOW() - timedelta(hours=1))  # a delayed security event
    missed(db, [x], todo=True, at=NOW())  # one dated after the erase
    db.profile_records.update_one({"_id": x}, {"$push": {"pending_events": {  # a delayed profile.changed
        "event_id": "ev_delayed_profile", "type": "profile.changed", "entity_id": x, "rev": 1,
        "at": NOW() - timedelta(hours=1)}}})
    arun(move_and_consume)
    receipts = list(db.events_receipts.find({"entity_id": x}))

    async def widen(d):  # the projection consumer's own path, an ids_only update after the erase
        p = projection.Proj(d, projection.PROJECTIONS["security_state"], projection.SECURITY_STATE)
        return await projection.apply(p, x, 99, {"at": NOW(), "locked": False}, "ids_only", family="security")
    widened = arun(widen)
    after = db.contracts_proj_security_state.find_one({"_id": x})
    assert send.sent == [] and receipts and {(r["status"], r["reason"]) for r in receipts} == {("skipped", "restricted")}
    assert widened == "restricted" and after["restricted"] and after["audience"] == "restricted"
    assert after["locked"] is None and before["audience"] == "restricted"
    _measure("Q-5b", {"delayed_security_events": 2, "delayed_profile_changed": 1, "notices": len(send.sent),
                      "receipts": sorted({f"{r['status']}:{r['reason']}" for r in receipts}),
                      "projection_after": after["audience"], "widen_attempt": widened})


# ------------------------------------------------------------------------------------------------ Q-5 (c)
def test_q5c_a_restored_replica_serves_zero_fields_and_zero_bytes_and_old_sessions_are_refused(er):
    db, sink, fake = er
    w = _erased(db, sink, "c")
    x, old = w["x"], w["old"]
    # the stale replica: the profile with fields and handle, the assets with their keys, the account, the sessions
    db.profile_records.replace_one({"_id": x}, old["profile"])
    for a in old["assets"]:
        db[ASSETS].replace_one({"_id": a["_id"]}, a)
    db.identity_accounts.replace_one({"_id": x}, old["account"])
    for s in old["sessions"]:
        db.identity_sessions.replace_one({"_id": s["_id"]}, {**s, "revoked_at": None}, upsert=True)
    for t in old["tokens"]:
        db.identity_tokens.replace_one({"_id": t["_id"]}, t, upsert=True)
    assert "wrapped_key" in db[ASSETS].find_one({"_id": w["aid"]})["pinned"]

    async def go(c):
        card, g, media = await surfaces(c, w["b"], w["x_h"], w["aid"])
        unknown = await c.get(CARD.format(UNKNOWN), headers=w["b"])
        raw = await c.get(f"/api/v1/storage/media/{w['aid']}", headers=w["b"])
        me = await c.get(ME, headers=w["a1"])
        auth = await c.get("/api/v1/auth/me", headers=w["a1"])
        fields = await profiles.read_for(profiles.db(), w["y"], x)
        return card, unknown, g, media, raw, me, auth, fields
    card, unknown, g, media, raw, me, auth, fields = run(go)
    assert _same_404(card, unknown, w["x_h"], UNKNOWN)  # the canonical 404
    assert g.status_code == 404 and media is None and raw.status_code == 404
    assert me.status_code == 401 and auth.status_code == 401  # a restored session of an erased account is refused
    assert fields == {}
    served = [r.content for r in (card, g, raw)]
    leaked = [(i, v) for i, b in enumerate(served) for v in ("Xena", "wrapped", "nonce") if v in b.decode(errors="ignore")]
    assert leaked == [], (leaked, served)
    _measure("Q-5c", {"restored": ["profile_records", "storage_assets", "identity_accounts", "identity_sessions"],
                      "card": card.status_code, "grant": g.status_code, "media": raw.status_code,
                      "me": me.status_code, "auth_me": auth.status_code, "fields_served": len(fields),
                      "bytes_served": 0 if media is None else len(media.content)})


# ------------------------------------------------------------------------------------------------ Q-5 (d)
def test_q5d_same_email_is_a_new_account_and_the_old_handle_is_never_reissued(er, monkeypatch):
    db, sink, fake = er
    w = _erased(db, sink, "d")
    old_suffix = w["x_h"][3:]
    draws = []
    real = profiles.secrets.token_hex

    def token_hex(n):  # the first handle drawn is the retired one: force the collision
        draws.append(old_suffix if not draws else real(n))
        return draws[-1]
    monkeypatch.setattr(profiles, "secrets", SimpleNamespace(token_hex=token_hex))

    async def go(c):
        fresh = await signed_in(c, sink, "t18xd@example.com", ip="6.6.6.6")
        new_id = await me_id(c, fresh)
        r = await c.patch(ME, headers=fresh, json={"expected_rev": 0, "fields": {"display_name": {"value": "Nova"}}})
        old_card = await c.get(CARD.format(w["x_h"]), headers=w["b"])
        unknown = await c.get(CARD.format(UNKNOWN), headers=w["b"])
        return new_id, r.json()["handle"], old_card, unknown
    new_id, new_h, old_card, unknown = run(go)
    assert new_id != w["x"] and draws[0] == old_suffix and new_h.startswith("pf_") and new_h != w["x_h"]
    assert _same_404(old_card, unknown, w["x_h"], UNKNOWN)
    assert db.identity_accounts.count_documents({"_id": w["x"], "email": {"$exists": True}}) == 0
    _measure("Q-5d", {"new_account_id_differs": True, "old_handle_reissued": False, "old_card": old_card.status_code})


# ------------------------------------------------------------------------------------------------ ops
def test_ops_identity_erasure_status_list_case_are_ids_only_audited_and_refuse_an_address(er):
    db, sink, fake = er
    w = _erased(db, sink, "o")

    async def go(c):
        await _world(c, sink, "o2")  # one more pending deletion, made due below
        d = identity_routes.db()
        return [await erasure_ops.run(d, "status", "ops-1", "weekly check"),
                await erasure_ops.run(d, "list", "ops-1", "weekly check"),
                await erasure_ops.run(d, "case", "ops-1", "weekly check", w["x"])]
    st, ls, cs = run(go)
    pending = db.identity_deletions.find_one({"state": "pending"})["_id"]
    _due(db, pending)

    async def dry(c):
        return await erasure_ops.run(identity_routes.db(), "status", "ops-1", "due check", dry_run=True)
    dr = run(dry)
    assert st["status"]["deletions"]["erased"] >= 1 and st["status"]["register"] >= 1
    assert any(r["account_id"] == w["x"] and r["stage"] == 8 for r in ls["cases"])
    assert cs["case"]["stage"] == 8 and sorted(cs["case"]["stages"]) == [str(n) for n in range(1, 9)]
    assert cs["case"]["erased_at"]
    assert [r["account_id"] for r in dr["due"]] == [pending]
    assert db.identity_deletions.find_one({"_id": pending})["state"] == "pending"  # the dry run claimed nothing
    blob = json.dumps([st, ls, cs, dr], default=str)
    assert "@" not in blob and "example.com" not in blob and w["x_h"] not in blob
    audits = list(db.identity_audit.find({"action": {"$regex": "^erasure_ops:"}}))
    assert len(audits) == 4 and {a["operator"] for a in audits} == {"ops-1"}

    async def bad(c):
        with pytest.raises(SystemExit):
            await erasure_ops.run(identity_routes.db(), "status", "ops@example.com", "x")
        with pytest.raises(SystemExit):
            await erasure_ops.run(identity_routes.db(), "case", "ops-1", "x")  # no account ID
    run(bad)
    assert db.identity_audit.count_documents({"action": {"$regex": "^erasure_ops:"}}) == 4  # refused: not audited
    _measure("ops", {"commands": ["status", "list", "case", "status --dry-run"], "audited": 4,
                     "address_in_output": 0, "operator_with_at": "refused"})


# ------------------------------------------------------------------------------------------------ Q-7
@pytest.mark.load_isolated  # a wall-clock threshold (T17-R2, D-53)
def test_q7_decide_p95_with_the_erased_fact():
    facts = [providers.OwnerFacts("CA", None, True), providers.OwnerFacts(None, None, False, True, True)]
    doc = {"_id": "O", "policy_epoch": 1, "fields": {"display_name": {"value": "v", "scope": policy.to_doc(
        policy.CampusScope())}}}
    viewers = [policy.Viewer("V", campus_id="CA", campus_active=True, campus_verified=True), policy.Viewer()]
    ns = []
    for i in range(10_000):
        t = time.perf_counter_ns()
        subj = profiles.subject(doc, facts[i % 2])  # the erased check: OwnerFacts.erased -> state erased
        policy.decide(viewers[i % 2], subj, "display_name")
        ns.append(time.perf_counter_ns() - t)
    q = statistics.quantiles(ns, n=100)
    p50, p95, p99 = q[49] / 1000, q[94] / 1000, q[98] / 1000
    assert p95 <= 500
    _measure("Q-7", {"calls": 10_000, "half_erased": True, "p50_us": round(p50, 2), "p95_us": round(p95, 2),
                     "p99_us": round(p99, 2), "must_us": 500, "includes": "subject() with the erased fact + decide"})


# ------------------------------------------------------------------------------------------------ T18-R1
def test_r1_ops_status_from_a_plain_shell_reports_the_preview_flag_on(er, monkeypatch):
    """The account-less `identity.erasure` check is on in preview (the audited environment rule) and the ops command
    line reads the environment the shared way, so a shell without APP_URL reports what the worker sees."""
    import os
    import subprocess
    import sys
    db, sink, fake = er
    env = {k: v for k, v in os.environ.items() if k != "APP_URL"}
    r = subprocess.run([sys.executable, "-m", "modules.identity.ops", "erasure", "status", "--operator", "ops-1",
                        "--reason", "r1 check", "--db", db.name], cwd=Path(__file__).resolve().parents[1], env=env,
                       capture_output=True, text=True, timeout=60)
    out = json.loads(r.stdout)
    assert r.returncode == 0 and out["environment"] == "preview" and out["status"]["flag_on"] is True
    rule = db.flags_rules.find_one({"key": "identity.erasure", "scope": "environment", "match": "preview"})
    assert rule["value"] is True and rule["operator"] and rule["reason"]  # audited
    assert db.flags_rules.count_documents({"key": "identity.erasure", "match": "production"}) == 0  # off: default
