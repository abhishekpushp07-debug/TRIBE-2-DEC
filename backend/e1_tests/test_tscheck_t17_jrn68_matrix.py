"""T17-A row 3 · JRN-68: 13 roles x fields x Owner/Campus/Public with fixture providers (providers passed / use()),
checked at direct read, card, old-client cached ETag, logs, exports and events; the policy gate is clean and flags a
fixture module that compares audiences. Profile stored in the live preview DB for a tscheck account."""
import json
import logging
import subprocess
import sys

import pytest

sys.path.insert(0, "/app/backend/e1_tests")
import t17  # noqa: E402

from modules.policy import providers  # noqa: E402
from modules.policy.gate import findings  # noqa: E402
from modules.policy.providers import CampusMembership  # noqa: E402
from modules.profile import store  # noqa: E402

A, B = "TSCHECK_CAMPUS_A", "TSCHECK_CAMPUS_B"
OWNER = "__owner__"
# role -> (viewer id or None/OWNER, facts, audiences it may see). Hand-written from the lattice.
ROLES = {
    "owner": (OWNER, {}, {"owner", "campus", "public"}),
    "guest": (None, {}, {"public"}),
    "same_campus_active": ("tscheck_v03", {"campus": (A, True, True)}, {"campus", "public"}),
    "same_campus_inactive": ("tscheck_v04", {"campus": (A, False, True)}, {"public"}),
    "other_campus": ("tscheck_v05", {"campus": (B, True, True)}, {"public"}),
    "same_tribe_other_campus": ("tscheck_v06", {"campus": (B, True, True), "tribe": "TSCHECK_TRIBE_T"}, {"public"}),
    "contact": ("tscheck_v07", {"rel": "contact"}, {"public"}),
    "blocked_same_campus": ("tscheck_v08", {"campus": (A, True, True), "rel": "blocked"}, set()),
    "muted_same_campus": ("tscheck_v09", {"campus": (A, True, True), "rel": "muted"}, set()),
    "recipient_list_member": ("tscheck_v10", {"lists": frozenset({"tscheck_list"})}, {"public"}),
    "minor_same_campus": ("tscheck_v11", {"campus": (A, True, True), "age": "minor"}, {"campus", "public"}),
    "restricted_market": ("tscheck_v12", {"market": "restricted"}, {"public"}),
    "old_client_guest": (None, {"client": "old"}, {"public"}),
}
FIELDS = ("display_name", "headline", "pronouns")
VALUES = {"display_name": "TsMx Name68", "headline": "TSCHECK_MX_HEAD_68", "pronouns": "tsmx68"}


@pytest.fixture(scope="module")
def owner():
    us = t17.users("e68", 1)
    yield us[0][0]
    t17.cleanup([us[0][0]])


def world(owner_id):
    w = t17.World(owner_id)
    for _, (vid, f, _) in ROLES.items():
        if vid in (None, OWNER):
            continue
        if "campus" in f:
            w.campus[vid] = CampusMembership(*f["campus"])
        if "tribe" in f:
            w.tribe[vid] = f["tribe"]
        if "rel" in f:
            w.rel[(owner_id, vid)] = f["rel"]
        if "lists" in f:
            w.lists[(owner_id, vid)] = f["lists"]
        if "age" in f:
            w.age[vid] = f["age"]
        if "market" in f:
            w.market[vid] = f["market"]
    return w


def test_actor_matrix_zero_false_allows_or_denies(owner, caplog, tmp_path, monkeypatch):
    from modules.platform_contracts import exports
    monkeypatch.setenv(exports.EXPORT_DIR_ENV, str(tmp_path / "exports"))
    w = world(owner)
    p = w.providers()
    false_allow, false_deny, stale_304 = [], [], []

    async def go(d):
        doc = await store.get(d, owner)
        rev = (doc or {}).get("profile_rev", 0)
        v = await store.patch(d, owner, rev, {f: {"value": VALUES[f], "audience": "public", "public_assent": True}
                                              for f in FIELDS}, p=p)
        rev, handle = v["profile_rev"], v["handle"]
        old_tags = {}  # role -> ETag from the widest (public) state, as an old client would have cached it
        for aud in ("public", "campus", "owner"):  # widest to narrowest
            if aud != "public":
                v = await store.patch(d, owner, rev, {f: {"audience": aud} for f in FIELDS}, p=p)
                rev = v["profile_rev"]
            for role, (vid, facts, may) in ROLES.items():
                viewer = owner if vid == OWNER else vid
                client = facts.get("client", "current")
                allowed = aud in may
                direct = await store.read_for(d, viewer, owner, client, p=p)
                got = await store.card(d, viewer, handle, client, p=p)
                cfields = got[0]["fields"] if got else {}
                for f in FIELDS:
                    for point, seen in (("direct_read", f in direct), ("card", f in cfields)):
                        if seen and not allowed:
                            false_allow.append((aud, role, f, point))
                        if allowed and not seen:
                            false_deny.append((aud, role, f, point))
                    if f in cfields and cfields[f] != VALUES[f]:
                        false_allow.append((aud, role, f, "card_value"))
                tag = got[1] if got else None
                if aud == "public":
                    old_tags[role] = tag
                elif old_tags.get(role) is not None and tag == old_tags[role] and may - {aud} != may:
                    stale_304.append((aud, role))  # the old cached ETag would revalidate to 304 of a wider card
        return handle
    # app loggers at DEBUG, everything else at INFO (pymongo.command DEBUG echoes raw commands: driver, not app)
    with caplog.at_level(logging.INFO), caplog.at_level(logging.DEBUG, logger="modules"):
        handle = t17.arun(go)
    assert providers.current() is providers.REAL
    logs = "\n".join(r.getMessage() for r in caplog.records)
    leaked_logs = [x for x in VALUES.values() if x in logs]
    print("LEAK_LOGGERS", sorted({r.name for r in caplog.records if any(x in r.getMessage() for x in VALUES.values())}))
    exp = ""
    for report in ("receipt_outcomes", "dlq_summary"):
        try:
            m = exports.run(t17.sdb(), report, "tscheck-t17", "tscheck_t17_matrix")
            exp += (exports.export_dir() / m["file"]).read_text() + json.dumps(m, default=str)
        except Exception as e:  # noqa: BLE001
            exp += f"<{report} export error {type(e).__name__}>"
    leaked_exports = [x for x in VALUES.values() if x in exp]
    ev = json.dumps(list(t17.sdb().events_outbox.find({"entity_id": owner})), default=str)
    leaked_events = [x for x in VALUES.values() if x in ev]
    cells = len(ROLES) * len(FIELDS) * 3
    print("MATRIX", {"cells": cells, "false_allow": false_allow, "false_deny": false_deny, "stale_304": stale_304,
                     "log_leaks": leaked_logs, "export_leaks": leaked_exports, "event_leaks": leaked_events,
                     "export_errors": "export error" in exp, "handle": handle[:6]})
    assert not false_allow and not false_deny and not stale_304
    assert not leaked_logs and not leaked_exports and not leaked_events


def test_policy_gate_clean_and_flags_fixture(tmp_path):
    r = subprocess.run([sys.executable, "-m", "modules.policy.gate"], cwd="/app/backend", capture_output=True,
                       text=True, timeout=120)
    print("GATE", r.returncode, r.stdout[:300])
    assert r.returncode == 0 and json.loads(r.stdout) == {"findings": []}
    mod = tmp_path / "tscheck_feed"
    mod.mkdir()
    (mod / "leak.py").write_text("def visible(post, viewer):\n    if post.audience == 'public':\n        return True\n"
                                 "    return post['audience'] in ('campus',)\n")
    f = findings(root=tmp_path, allow={})
    print("FIXTURE FINDINGS", f)
    assert any(x["code"] == "audience_compare" and x["path"] == "tscheck_feed/leak.py" for x in f)
