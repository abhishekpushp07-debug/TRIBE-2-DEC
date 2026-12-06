"""Tribe 17 P1 · CS-019 the policy module and profile field audiences (REQ-85..REQ-89, JRN-65..JRN-68, Q-1, Q-7).

In-process app (identity + profile routers) under the real BudgetMiddleware and IdempotencyMiddleware. The
13-role actor matrix (04-pocket-method.md) runs on fixture providers (`policy.providers.use`); the real providers
return "none". Measurements go to /tmp/t17p1_measure.json for the evidence.
"""
import asyncio
import json
import logging
import statistics
import sys
import time
from pathlib import Path

import httpx
import pytest
from fastapi.exceptions import RequestValidationError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from modules import policy  # noqa: E402
from modules.identity.tests.support import H, app as id_app, email_ticket, ident  # noqa: E402,F401
from modules.platform_api import budgets  # noqa: E402
from modules.platform_api.budgets import BudgetMiddleware  # noqa: E402
from modules.platform_api.idempotency import IdempotencyMiddleware  # noqa: E402
from modules.platform_api.problems import validation_problem  # noqa: E402
from modules.platform_contracts import exports, gate as events_gate, lineage  # noqa: E402
from modules.platform_contracts.registry import REGISTRY  # noqa: E402
from modules.platform_events import producer, relay  # noqa: E402
from modules.platform_flags import cli as flags_cli  # noqa: E402
from modules.policy import gate as policy_gate, providers  # noqa: E402
from modules.policy.providers import CampusMembership, Providers  # noqa: E402
from modules.profile import routes as profile_routes, store  # noqa: E402

ME = "/api/v1/profile/me"
MEASURE = Path("/tmp/t17p1_measure.json")
BACKEND = Path(__file__).resolve().parents[1]


def _measure(key, value):
    data = json.loads(MEASURE.read_text()) if MEASURE.exists() else {}
    data[key] = value
    MEASURE.write_text(json.dumps(data, indent=1, default=str))


@pytest.fixture()
def prof(ident):
    db, sink, _ = ident
    flags_cli.set_rule(db, "profile.cards", "environment", "preview", True, "tests", "on in preview")
    providers.use(None)
    budgets.reset()
    yield db, sink
    providers.use(None)


def _app():
    a = id_app()
    a.include_router(profile_routes.router)
    a.include_router(profile_routes.cards)  # P2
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


def arun(fn):
    """`fn(db)` on a fresh loop with fresh app clients (motor clients bind to their first loop)."""
    from tests.worker_db import install_small_app_clients
    install_small_app_clients()

    async def go():
        return await fn(store.db())
    return asyncio.run(go())


async def signed_in(c, sink, email, ip="9.9.9.9"):
    v = await email_ticket(c, sink, email, ip)
    r = await c.post("/api/v1/auth/session", json={"ticket": v["ticket"], "age_confirmed": True},
                     headers={"x-forwarded-for": ip})
    assert r.status_code == 200, r.text
    return {"authorization": f"Bearer {r.json()['access_token']}"}


async def me_id(c, auth):
    return (await c.get("/api/v1/auth/me", headers=auth)).json()["account"]["id"]


# --------------------------------------------------------------------------------------------- fixture world
class World:
    """Owner O on campus CAMPUS_A_001 and Tribe TRIBE_T_001, publicly eligible. Content-neutral fixture ids."""

    def __init__(self, owner, eligible=True):
        self.owner, self.eligible = owner, eligible
        self.campus = {owner: CampusMembership("CAMPUS_A_001", True, True)}
        self.tribe = {owner: "TRIBE_T_001"}
        self.rel, self.lists, self.age, self.market, self.expired = {}, {}, {}, {}, set()

    async def campus_of(self, a):
        return self.campus.get(a)

    def providers(self):
        w = self

        class M:
            async def campus(self, a):
                return w.campus.get(a)

            async def tribe(self, a):
                return w.tribe.get(a)

        class R:
            async def relation(self, o, v):
                return w.rel.get((o, v), "none")

            async def recipient_lists(self, o, v):
                return w.lists.get((o, v), frozenset())

        class E:
            async def public_eligible(self, a):
                return w.eligible if a == w.owner else False

            async def age(self, a):
                return w.age.get(a, "unknown")

            async def market(self, a):
                return w.market.get(a, "ok")

            async def expired(self, a):
                return a in w.expired
        return Providers(M(), R(), E())


# The 13 roles (PB p.18): their fixture facts and, independently, the audiences each may see on O's profile
# (O: campus A, Tribe T, eligible, assent given). Written by hand from the lattice, not computed by the policy.
ROLES = {
    "public_guest": (None, {}, {"public"}),
    "same_campus_active_member": ("V02", {"campus": ("CAMPUS_A_001", True, True)}, {"campus", "public"}),
    "verified_member_other_campus": ("V03", {"campus": ("CAMPUS_B_001", True, True)}, {"public"}),
    "same_tribe_other_campus": ("V04", {"campus": ("CAMPUS_B_001", True, True), "tribe": "TRIBE_T_001"}, {"public"}),
    "ordinary_contact": ("V05", {"rel": "contact"}, {"public"}),
    "blocked_actor": ("V06", {"campus": ("CAMPUS_A_001", True, True), "rel": "blocked"}, set()),
    "moderator": ("V07", {"campus": ("CAMPUS_B_001", True, True)}, {"public"}),
    "steward": ("V08", {"campus": ("CAMPUS_A_001", True, True), "tribe": "TRIBE_T_001"}, {"campus", "public"}),
    "eligible_adult": ("V09", {"age": "adult"}, {"public"}),
    "unknown_age": ("V10", {"age": "unknown"}, {"public"}),
    "restricted_market": ("V11", {"market": "restricted"}, {"public"}),
    "expired_eligibility": ("V12", {"campus": ("CAMPUS_A_001", False, True), "expired": True}, {"public"}),
    "old_client": (None, {"client": "old"}, {"public"}),
}
AUDS = ("owner", "campus", "public")
POINTS = ("mutation", "stored_state", "direct_read", "cached_delivery", "logs", "exports", "events")


def install(world, ids):
    for role, (vid, facts, _) in ROLES.items():
        v = ids.get(role)
        if v is None:
            continue
        if "campus" in facts:
            world.campus[v] = CampusMembership(*facts["campus"])
        if "tribe" in facts:
            world.tribe[v] = facts["tribe"]
        if "rel" in facts:
            world.rel[(world.owner, v)] = facts["rel"]
        if "age" in facts:
            world.age[v] = facts["age"]
        if "market" in facts:
            world.market[v] = facts["market"]
        if facts.get("expired"):
            world.expired.add(v)
    providers.use(world.providers())


# ------------------------------------------------------------------------------------------------- JRN-65
def test_jrn65_owner_sets_fields_rev_bumps_and_profile_changed_ids_only(prof):
    db, sink = prof

    async def go(c):
        auth = await signed_in(c, sink, "p17a@example.com")
        first = (await c.get(ME, headers=auth)).json()
        r = await c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {
            "display_name": {"value": "Ana  Rao", "audience": "campus"},
            "headline": {"value": "Second year, physics", "audience": "owner"}}})
        again = (await c.get(ME, headers=auth)).json()
        return first, r, again, await me_id(c, auth)
    first, r, again, acc = run(go)
    assert first == {"profile_rev": 0, "policy_epoch": 0, "handle": None, "public_eligible": False, "fields": {  # P2
        "display_name": {"value": None, "audience": "campus"}, "headline": {"value": None, "audience": "owner"},
        "pronouns": {"value": None, "audience": "owner"}, "avatar": {"value": None, "audience": "campus"}}}
    assert r.status_code == 200, r.text
    assert again == r.json() and again["profile_rev"] == 1 and again["policy_epoch"] == 1
    assert again["fields"]["display_name"] == {"value": "Ana  Rao", "audience": "campus"}
    assert again["fields"]["headline"] == {"value": "Second year, physics", "audience": "owner"}
    doc = db.profile_records.find_one({"_id": acc})
    (ev,) = doc["pending_events"]
    assert set(ev) == set(producer.EVENT_KEYS) and ev["type"] == "profile.changed" and ev["entity_id"] == acc
    assert ev["rev"] == 1 and "Ana" not in json.dumps(ev, default=str)

    async def move(d):
        fence = await relay.acquire(d, "t17-p1", 30)
        await relay.relay_once(d, fence)
        await relay.release(d, "t17-p1", fence)
    arun(move)
    out = db.events_outbox.find_one({"type": "profile.changed", "entity_id": acc})
    assert "todo" not in out  # T17 P2: no subscriber, so no `todo` and no pending-age alarm
    from modules.platform_events import dlq
    assert arun(dlq.check)["pending_oldest_s"] is None
    assert out and "Ana" not in json.dumps(out, default=str) and "physics" not in json.dumps(out, default=str)
    assert REGISTRY["profile.changed"].data_class == "ids_only" and REGISTRY["profile.changed"].producer == "profile"


# ------------------------------------------------------------------------------------------------- JRN-66
def test_jrn66_two_edits_with_the_same_rev_one_wins_one_conflicts(prof):
    db, sink = prof

    async def go(c):
        auth = await signed_in(c, sink, "p17b@example.com")
        outcomes = []
        for rnd in range(20):  # round 0 races the first write (the upsert); later rounds race a CAS on profile_rev
            rev = (await c.get(ME, headers=auth)).json()["profile_rev"]
            a, b = await asyncio.gather(*(c.patch(ME, headers=auth, json={"expected_rev": rev, "fields": {
                "display_name": {"value": f"Name {rnd} {k}"}}}) for k in "ab"))
            outcomes.append(sorted([a.status_code, b.status_code]))
            loser = a if a.status_code == 409 else b
            assert loser.json()["code"] == "profile_conflict" and loser.json()["profile_rev"] == rev + 1
        return outcomes, (await c.get(ME, headers=auth)).json()
    outcomes, final = run(go)
    assert outcomes == [[200, 409]] * 20 and final["profile_rev"] == 20
    _measure("JRN-66", {"rounds": 20, "one_wins_one_409": 20, "final_rev": final["profile_rev"]})


# ------------------------------------------------------------------------------------------------- JRN-67
def test_jrn67_public_needs_eligibility_then_assent(prof):
    db, sink = prof

    async def go(c):
        auth = await signed_in(c, sink, "p17c@example.com")
        acc = await me_id(c, auth)
        out = {"ineligible": await c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {
            "display_name": {"value": "Kiran", "audience": "public", "public_assent": True}}})}
        w = World(acc)
        providers.use(w.providers())
        out["no_assent"] = await c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {
            "display_name": {"value": "Kiran", "audience": "public"}}})
        out["tribe"] = await c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {
            "headline": {"value": "x", "audience": "tribe"}}})
        out["ok"] = await c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {
            "display_name": {"value": "Kiran", "audience": "public", "public_assent": True}}})
        out["edit_without_assent"] = await c.patch(ME, headers=auth, json={"expected_rev": 1, "fields": {
            "display_name": {"value": "Kiran R"}}})
        return out, acc
    out, acc = run(go)
    assert out["ineligible"].status_code == 403 and out["ineligible"].json()["code"] == "profile_public_ineligible"
    assert out["no_assent"].status_code == 422 and out["no_assent"].json()["code"] == "profile_public_assent_required"
    assert out["tribe"].status_code == 422 and out["tribe"].json()["code"] == "profile_audience_unavailable"
    assert out["ok"].status_code == 200 and out["ok"].json()["fields"]["display_name"]["audience"] == "public"
    assert out["edit_without_assent"].json()["code"] == "profile_public_assent_required"  # every Public change
    for k in ("ineligible", "no_assent", "tribe", "edit_without_assent"):
        assert "Kiran" not in out[k].text and out[k].headers["content-type"].startswith("application/problem+json")
    assert db.profile_records.find_one({"_id": acc})["fields"]["display_name"]["public_assent_at"]


@pytest.mark.parametrize("field,value,rule", [
    ("display_name", "", "length"), ("display_name", "x" * 41, "length"), ("headline", "y" * 121, "length"),
    ("pronouns", "z" * 21, "length"), ("display_name", "Ana\u200bRao", "forbidden_character"),
    ("headline", "line\nbreak", "forbidden_character"), ("headline", "Rao\u202e", "forbidden_character"),
    ("headline", "see https://x.example", "no_links_or_emails"), ("headline", "www.site.com", "no_links_or_emails"),
    ("headline", "mail ana@example.com", "no_links_or_emails"), ("display_name", "ａｎａ．ｃｏｍ", "no_links_or_emails"),
    ("display_name", "ana.in", "no_links_or_emails"), ("nickname", "x", "unknown_field")])
def test_req86_text_rules(prof, field, value, rule):
    db, sink = prof

    async def go(c):
        auth = await signed_in(c, sink, "p17d@example.com")
        return await c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {field: {"value": value}}})
    r = run(go)
    assert r.status_code == 422 and r.json()["code"] == "profile_invalid" and r.json()["rule"] == rule, r.text
    assert len(value) < 4 or value not in r.text  # the refused value is never echoed


def test_req86_nfc_trim_and_empty_optional_fields(prof):
    db, sink = prof

    async def go(c):
        auth = await signed_in(c, sink, "p17e@example.com")
        return await c.patch(ME, headers=auth, json={"expected_rev": 0, "fields": {
            "display_name": {"value": "  Re\u0301ka "}, "headline": {"value": ""}, "pronouns": {"value": "she/her"}}})
    r = run(go)
    f = r.json()["fields"]
    assert f["display_name"]["value"] == "R\u00e9ka" and f["headline"]["value"] == "" and f["pronouns"]["value"] == "she/her"


def test_flag_off_is_the_canonical_404_and_routes_are_in_openapi(prof):
    db, sink = prof

    async def go(c):
        auth = await signed_in(c, sink, "p17f@example.com")
        flags_cli.set_rule(db, "profile.cards", "environment", "preview", False, "tests", "off")
        from modules.platform_flags import store as flags_store
        flags_store.reset_cache()
        return await c.get(ME, headers=auth), await c.get("/api/v1/nope", headers=auth)
    off, unknown = run(go)
    from modules.platform_flags.guard import problem_404
    assert off.status_code == 404 and off.content == problem_404(ME).body  # the canonical 404 (T12)
    from server import app
    paths = app.openapi()["paths"]
    assert set(paths[ME]) == {"get", "patch"}


def test_idempotent_patch_replays_one_write(prof):
    db, sink = prof

    async def go(c):
        auth = await signed_in(c, sink, "p17g@example.com")
        body = {"expected_rev": 0, "fields": {"display_name": {"value": "Mira"}}}
        k = {**auth, "idempotency-key": "k-t17-p1-idem-000001"}
        a, b = await c.patch(ME, headers=k, json=body), await c.patch(ME, headers=k, json=body)
        return a, b, (await c.get(ME, headers=auth)).json()
    a, b, final = run(go)
    assert a.status_code == b.status_code == 200 and a.json() == b.json() and final["profile_rev"] == 1


# ------------------------------------------------------------------------------------------- JRN-68 / Q-1
def test_jrn68_q1_actor_matrix_zero_false_allows_at_every_enforcement_point(prof, caplog, tmp_path, monkeypatch):
    db, sink = prof
    monkeypatch.setenv(exports.EXPORT_DIR_ENV, str(tmp_path / "exports"))

    async def setup(c):
        owner = await signed_in(c, sink, "p17owner@example.com")
        ids = {}
        for i, (role, (vid, _, _)) in enumerate(ROLES.items()):
            if vid is not None:
                a = await signed_in(c, sink, f"p17{vid.lower()}@example.com", f"9.9.{i}.9")
                ids[role] = await me_id(c, a)
        return owner, await me_id(c, owner), ids
    owner_auth, owner, ids = run(setup)
    world = World(owner)
    install(world, ids)
    values = {"display_name": "MATRIX_NAME_001", "headline": "MATRIX_HEADLINE_001", "pronouns": "MATRIX_PRN_001"}
    rows, false_allow, false_deny = 0, [], []

    async def matrix(d):
        nonlocal rows
        rev = 0
        for field, val in values.items():
            for aud in AUDS:
                prev = await store.get(d, owner)
                stale = store.subject(prev, await providers.owner_facts(owner)) if prev else None
                out = await store.patch(d, owner, rev, {field: {"value": val, "audience": aud, "public_assent": True}})
                rev = out["profile_rev"]
                doc = await store.get(d, owner)
                assert doc["fields"][field]["scope"] == policy.to_doc(store.OFFERED[aud])  # stored state
                for role, (_, facts, allowed) in ROLES.items():
                    vid = ids.get(role)
                    want = aud in allowed
                    got_read = field in await store.read_for(d, vid, owner, facts.get("client", "current"))
                    # cached delivery: a subject built before this change is never consulted; the read path
                    # always rebuilds it, so the same viewer on the current epoch gets the current answer
                    got_cached = field in await store.read_for(d, vid, owner, "old")
                    for point, got in (("direct_read", got_read), ("cached_delivery", got_cached)):
                        rows += 1
                        if got and not want:
                            false_allow.append((role, field, aud, point))
                        if want and not got:
                            false_deny.append((role, field, aud, point))
                    if stale is not None and vid is not None:  # mutation: a non-owner edit touches only their own
                        before = (await store.get(d, owner))["profile_rev"]
                        try:
                            await store.patch(d, vid, 0, {"pronouns": {"value": "x"}})
                        except store.Problem:
                            pass
                        rows += 1
                        if (await store.get(d, owner))["profile_rev"] != before:
                            false_allow.append((role, field, aud, "mutation"))
                    rows += 1  # stored state: the owner's document names no viewer
                    if vid is not None and vid in json.dumps(doc, default=str):
                        false_allow.append((role, field, aud, "stored_state"))
    # every logger at INFO (the served level) and the app's own modules at DEBUG; the driver's DEBUG command
    # monitor (pymongo.command) echoes whole documents and is never enabled in any environment
    with caplog.at_level(logging.INFO), caplog.at_level(logging.DEBUG, logger="modules"):
        arun(matrix)
    logs = "\n".join(r.getMessage() for r in caplog.records)
    leaked_logs = [v for v in values.values() if v in logs]
    rows += 1
    exp = ""
    for report in ("receipt_outcomes", "dlq_summary"):  # every operator export that exists today
        m = exports.run(db, report, "tests", "t17_matrix")
        exp += (exports.export_dir() / m["file"]).read_text() + json.dumps(m, default=str)
    leaked_exports = [v for v in values.values() if v in exp]
    events = [e for x in db.profile_records.find({}, {"pending_events": 1}) for e in x.get("pending_events", [])]
    events += list(db.events_outbox.find({"type": "profile.changed"}))
    leaked_events = [e for e in events if set(e) - {*producer.EVENT_KEYS, "_id", "v", "relay_fence", "relayed_at"}
                     or any(v in json.dumps(e, default=str) for v in values.values())]
    rows += 2
    assert not false_allow and not leaked_logs and not leaked_exports and not leaked_events, (
        false_allow, leaked_logs, leaked_exports, leaked_events[:2])
    assert not false_deny, false_deny  # and every decision matches the lattice
    assert len(events) >= 9
    _measure("Q-1", {"roles": 13, "fields": 3, "audiences": list(AUDS), "points": list(POINTS), "checks": rows,
                     "false_allows": len(false_allow), "false_denies": len(false_deny),
                     "log_leaks": len(leaked_logs), "export_leaks": len(leaked_exports),
                     "event_leaks": len(leaked_events), "profile_changed_events": len(events)})


def test_real_providers_today_campus_reaches_only_the_owner_and_public_is_never_eligible(prof):
    db, sink = prof

    async def go(c):
        a = await signed_in(c, sink, "p17h@example.com")
        b = await signed_in(c, sink, "p17i@example.com", "9.9.9.8")
        await c.patch(ME, headers=a, json={"expected_rev": 0, "fields": {"display_name": {"value": "Only Me"}}})
        return await me_id(c, a), await me_id(c, b)
    owner, other = run(go)

    async def reads(d):
        return (await store.read_for(d, owner, owner), await store.read_for(d, other, owner),
                await store.read_for(d, None, owner))
    mine, theirs, guest = arun(reads)
    assert mine["display_name"] == "Only Me" and theirs == {} and guest == {}


def test_req88_a_card_from_an_older_epoch_never_grants(prof):
    """200 widen-then-narrow races: a stale subject would allow, but every read rebuilds from the current epoch."""
    db, sink = prof

    async def setup(c):
        return await me_id(c, await signed_in(c, sink, "p17j@example.com"))
    owner = run(setup)
    providers.use(World(owner).providers())

    async def races(d):
        rev, served, stale_allows = 0, 0, 0
        for i in range(200):
            rev = (await store.patch(d, owner, rev, {"headline": {"value": "RACE_HEADLINE_001", "audience": "public",
                                                                  "public_assent": True}}))["profile_rev"]
            old = store.subject(await store.get(d, owner), await providers.owner_facts(owner))
            narrow = store.patch(d, owner, rev, {"headline": {"audience": "owner"}})
            read = store.read_for(d, None, owner, "old")
            res = await asyncio.gather(narrow, read)
            rev = res[0]["profile_rev"]
            stale_allows += policy.decide(policy.Viewer(), old, "headline").allow  # what a cache would have said
            served += "headline" in await store.read_for(d, None, owner, "old")
        return served, stale_allows, old.epoch
    served, stale, epoch = arun(races)
    assert served == 0 and stale == 200
    _measure("REQ-88", {"races": 200, "hidden_served_after_narrowing": served, "stale_subject_would_allow": stale})


# ------------------------------------------------------------------------------------------- the lattice
def _subject(scope, eligible=True, assent=True):
    return policy.Subject(owner_id="O", fields={"f": policy.FieldAudience(scope, assent)}, owner_campus_id="CA",
                          owner_tribe_id="TT", owner_public_eligible=eligible)


def test_all_six_levels_are_representable_and_cumulative():
    v = {"owner": policy.Viewer("O"), "recipient": policy.Viewer("R", recipient_lists=frozenset({"L1"})),
         "campus": policy.Viewer("C", campus_id="CA", campus_active=True),
         "tribe": policy.Viewer("T", campus_id="CB", campus_active=True, tribe_id="TT"),
         "invited": policy.Viewer("I", campus_id="CI", campus_active=True, campus_verified=True),
         "anyone": policy.Viewer("X"), "guest": policy.Viewer()}
    scopes = [policy.OwnerScope(), policy.RecipientsScope("L1"), policy.CampusScope(), policy.TribeScope(),
              policy.InvitedCampusesScope(frozenset({"CI"})), policy.PublicScope()]
    expected = {  # by hand: who each level reaches
        "OwnerScope": {"owner"}, "RecipientsScope": {"owner", "recipient"}, "CampusScope": {"owner", "campus"},
        "TribeScope": {"owner", "campus", "tribe"}, "InvitedCampusesScope": {"owner", "campus", "tribe", "invited"},
        "PublicScope": set(v)}
    for s in scopes:
        got = {k for k, who in v.items() if policy.decide(who, _subject(s), "f").allow}
        assert got == expected[type(s).__name__], (s, got)
        assert policy.from_doc(policy.to_doc(s)) == s
    assert policy.narrowest(policy.PublicScope(), policy.CampusScope(), policy.TribeScope()) == policy.CampusScope()
    assert policy.decide(v["anyone"], _subject(policy.PublicScope(), eligible=False), "f").reason == "public_ineligible"
    assert policy.decide(v["anyone"], _subject(policy.PublicScope(), assent=False), "f").reason == "public_no_assent"
    assert policy.decide(v["owner"], _subject(policy.PublicScope()), "nope").reason == "unknown_field"
    with pytest.raises(policy.UnknownAudience):
        policy.from_doc({"kind": "everyone"})
    closed = policy.Subject(owner_id="O", fields={"f": policy.FieldAudience(policy.PublicScope(), True)},
                            owner_public_eligible=True, state="closed")
    assert not policy.decide(v["guest"], closed, "f").allow


def test_an_unreadable_stored_audience_is_denied(prof):
    db, sink = prof

    async def go(c):
        return await me_id(c, await signed_in(c, sink, "p17k@example.com"))
    owner = run(go)
    arun(lambda d: store.patch(d, owner, 0, {"headline": {"value": "ODD_001"}}))
    db.profile_records.update_one({"_id": owner}, {"$set": {"fields.headline.scope": {"kind": "everyone"}}})
    w = World(owner)
    w.campus["G"] = CampusMembership("CAMPUS_A_001", True, True)
    providers.use(w.providers())
    assert "headline" not in arun(lambda d: store.read_for(d, "G", owner))


# ------------------------------------------------------------------------------------------------- Q-7
@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_q7_decide_p95_microseconds():
    subj = _subject(policy.InvitedCampusesScope(frozenset({"CI"})))
    viewers = [policy.Viewer("X"), policy.Viewer("C", campus_id="CA", campus_active=True), policy.Viewer(),
               policy.Viewer("I", campus_id="CI", campus_active=True, campus_verified=True)]
    ns = []
    for i in range(10_000):
        t = time.perf_counter_ns()
        policy.decide(viewers[i % 4], subj, "f")
        ns.append(time.perf_counter_ns() - t)
    q = statistics.quantiles(ns, n=100)
    p50, p95, p99 = q[49] / 1000, q[94] / 1000, q[98] / 1000
    assert p95 <= 500
    _measure("Q-7", {"calls": 10_000, "p50_us": round(p50, 2), "p95_us": round(p95, 2), "p99_us": round(p99, 2),
                     "must_us": 500, "plan_us": 100})


# ------------------------------------------------------------------------------------------------- the gate
def test_policy_gate_is_clean_and_fails_on_a_fixture_that_compares_audiences(tmp_path):
    assert policy_gate.findings() == []
    mod = tmp_path / "feed"
    mod.mkdir()
    (mod / "bad.py").write_text(
        "from modules.policy.lattice import Level\n"
        "def visible(post, viewer):\n"
        "    if post['audience'] == 'public':\n"
        "        return True\n"
        "    return [p for p in post['items'] if p.get('audience') in ('campus',)]\n"
        "def ok(post):\n"
        "    return post.audience is None or 'audience' in post\n")
    found = policy_gate.findings(tmp_path, allow={})
    kinds = sorted({f["code"] for f in found})
    assert kinds == ["audience_branch", "audience_compare", "lattice_internals"], found
    assert next(f for f in found if f["code"] == "audience_compare")["count"] == 2  # presence checks do not count
    r = __import__("subprocess").run([sys.executable, "-m", "modules.policy.gate"], cwd=BACKEND, capture_output=True,
                                     text=True, timeout=60)
    assert r.returncode == 0 and json.loads(r.stdout) == {"findings": []}
    _measure("gate", {"tree_findings": 0, "fixture_findings": found})


def test_contracts_and_lineage_stay_clean():
    assert events_gate.findings() == []
    acc = {e["access"] for e in lineage.direct_access()}
    assert not any(a.startswith("profile->identity") for a in acc)
    assert "profile.changed" in producer.TYPES and "profile_records" in relay.SOURCES
