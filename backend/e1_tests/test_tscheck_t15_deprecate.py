"""JRN-45: ops contract deprecate (>=14 day window, extend only, adapter kept, audited, refusals) and adoption."""
from datetime import timedelta

import t15c


def test_deprecate_window_refusals_extend_only_and_audit():
    from modules.platform_contracts import adapters, versions
    dbn = t15c.harness_name()
    T = t15c.T
    try:
        d = t15c.mdb(dbn)
        dep = lambda *extra: t15c.ops_json(dbn, "contract", "deprecate", "--type", T, *extra)  # noqa: E731
        rc, _, err = dep("--version", "0", "--operator", "tscheck-sdet", "--reason", "tscheck", "--window-days", "13")
        assert rc != 0 and "at least 14" in err, err
        for bad, why in ((["--version", "1"], "current"), (["--version", "9"], "unknown")):
            rc, _, err = dep(*bad, "--operator", "tscheck-sdet", "--reason", "tscheck")
            assert rc != 0 and why in err, err
        rc, _, err = dep("--version", "0", "--operator", "op@x.io", "--reason", "tscheck")
        assert rc != 0 and "address" in err, err
        rc, _, err = t15c.ops_json(dbn, "contract", "deprecate", "--type", "identity.nope", "--version", "0",
                                   "--operator", "tscheck-sdet", "--reason", "tscheck")
        assert rc != 0 and "unknown" in err, err
        assert d[versions.VERSIONS].count_documents({}) == 0  # nothing recorded by refusals
        rc, out, err = dep("--version", "0", "--operator", "tscheck-sdet", "--reason", "tscheck")
        assert rc == 0, err
        doc = d[versions.VERSIONS].find_one({"_id": f"{T}@v0"})
        assert doc["state"] == "deprecated" and doc["adapter_kept"] is True
        assert doc["window_ends"] - doc["deprecated_at"] >= timedelta(days=14)
        ends14 = doc["window_ends"]
        rc, _, _ = dep("--version", "0", "--operator", "tscheck-sdet", "--reason", "extend", "--window-days", "30")
        assert rc == 0
        ends30 = d[versions.VERSIONS].find_one({"_id": f"{T}@v0"})["window_ends"]
        assert ends30 > ends14 + timedelta(days=15)
        rc, _, _ = dep("--version", "0", "--operator", "tscheck-sdet", "--reason", "shorten", "--window-days", "14")
        doc = d[versions.VERSIONS].find_one({"_id": f"{T}@v0"})
        assert doc["window_ends"] == ends30, "window shortened"
        assert [a["action"] for a in doc["audit"]] == ["deprecate"] * 3
        assert {a["by"] for a in doc["audit"]} == {"tscheck-sdet"}
        assert (T, 0) in adapters.ADAPTERS
    finally:
        t15c.drop(dbn)


def test_adoption_shows_last_use_per_actor(monkeypatch):
    from modules.platform_contracts import exports, versions
    import tempfile
    t15c.Fake(monkeypatch)
    versions._seen.clear()
    dbn = t15c.harness_name()
    T = t15c.T
    try:
        d = t15c.mdb(dbn)
        a, b, r, cur = t15c.make(d, 4)
        t15c.lock(dbn, cur)  # a current-version (ids_only) receipt for the export to read
        t15c.old_rows(d, [a])  # consumer reads v0
        from modules.platform_events.producer import event_id
        d.identity_accounts.update_one({"_id": b}, {"$set": {"relay_fence": 0}, "$push": {"pending_events": {
            "v": 0, "event_id": event_id(), "type": T, "entity_id": b, "seq": 2, "at": t15c.now(),
            "origin": "lock by support"}}})  # relay moves a v0 pending event
        t15c.run_harness(dbn, t15c.t15b.move_and_consume)
        t15c.old_rows(d, [r], todo=False)
        run = t15c.plan(dbn)
        t15c.inspect(dbn, run["_id"])
        p = t15c.cli(dbn, "replay", "--apply", run["_id"], "--operator", "tscheck-sdet", "--reason", "operator_test",
                     "--fake-provider", tempfile.mktemp(prefix="tscheck-t15c-"))
        assert p.returncode == 0, p.stderr[-300:]
        monkeypatch.setenv(exports.EXPORT_DIR_ENV, tempfile.mkdtemp(prefix="tscheck-t15c-"))
        exports.run(d, "receipt_outcomes", "tscheck-sdet", "tscheck")
        tok = versions.ACTOR.set("job:tscheck_nightly")
        try:
            versions.note_sync(d, "ignored", T, 0)
        finally:
            versions.ACTOR.reset(tok)
        rc, out, err = t15c.ops_json(dbn, "contract", "adoption", "--type", T)
        assert rc == 0, err
        rows = out["adoption"]["adoption"]
        actors = {x["actor"]: x for x in rows}
        kinds = {x["kind"] for x in rows}
        assert {"consumer", "relay", "replay", "export", "job"} <= kinds, sorted(actors)
        assert f"replay:{run['_id']}" in actors and "job:tscheck_nightly" in actors and "relay" in actors
        assert any(x["actor"] == "consumer:security_notice" and x["version"] == 0 for x in rows), rows
        assert any(x["actor"] == "relay" and x["version"] == 0 for x in rows), rows
        assert all(x.get("last_used_at") for x in rows)
    finally:
        t15c.drop(dbn)
