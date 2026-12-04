"""T14 JRN-11: dry run writes exactly one events_replay_runs doc with counts per plan; no sends, no receipt changes."""
import t14


def test_dry_run_one_doc_no_side_effects(tmp_path):
    dbn = t14.harness_name()
    sink = str(tmp_path / "sends.jsonl")
    try:
        rows, _ = t14.build(dbn, 3)
        d = t14.mdb(dbn)
        # make one notice "missed": remove its receipt in our own harness DB
        d.events_receipts.delete_one({"_id": f"security_notice:{rows[0][1]}"})
        before = list(d.events_receipts.find({}, sort=[("_id", 1)]))
        w0 = t14.ns_writes(dbn)
        rc, out, err = t14.ops_rc("replay", "--dry-run", "--consumer", "security_notice", "--from=-1d",
                                  "--operator", "tscheck-sdet", "--reason", "operator_test", "--db", dbn,
                                  "--fake-provider", sink)
        assert rc == 0, (out, err)
        w1 = t14.ns_writes(dbn)
        changed = {k: w1.get(k, 0) - w0.get(k, 0) for k in w1 if w1.get(k, 0) != w0.get(k, 0)}
        assert changed == {f"{dbn}.events_replay_runs": 1}, changed
        runs = list(d.events_replay_runs.find({}))
        assert len(runs) == 1 and runs[0]["_id"] == out["_id"] and runs[0]["state"] == "dry_run"
        c = runs[0]["counts"]
        assert set(c) == {"would_apply", "already_applied", "restricted", "schema_refused"}, c
        assert c["would_apply"] == 1 and c["already_applied"] == 2, c
        assert list(d.events_receipts.find({}, sort=[("_id", 1)])) == before
        assert t14.sink_lines(sink) == []
        print("run", out["_id"], "counts", c, "writes", changed)
    finally:
        t14.drop(dbn)
