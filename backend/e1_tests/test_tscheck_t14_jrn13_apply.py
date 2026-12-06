"""T14 JRN-13: apply an inspected dry run -> only would_apply rows send; refusals run_not_inspected / run_expired /
run_not_found / run_done."""
from datetime import datetime, timedelta, timezone

import t14


def test_apply_inspected_and_refusals(tmp_path):
    dbn = t14.harness_name()
    sink = str(tmp_path / "sends.jsonl")
    base = ["--operator", "tscheck-sdet", "--reason", "operator_test", "--db", dbn, "--fake-provider", sink]
    try:
        rows, _ = t14.build(dbn, 3)
        d = t14.mdb(dbn)
        missed = rows[0][1]
        d.events_receipts.delete_one({"_id": f"security_notice:{missed}"})

        def dry():
            rc, out, err = t14.ops_rc("replay", "--dry-run", "--from=-1d", *base)
            assert rc == 0, (out, err)
            return out["_id"]

        rc, out, _ = t14.ops_rc("replay", "--apply", "rpl_tscheck_nope", *base)
        assert rc == 3 and out["refused"] == "run_not_found", out
        run = dry()
        rc, out, _ = t14.ops_rc("replay", "--apply", run, *base)
        assert rc == 3 and out["refused"] == "run_not_inspected", out
        # expired: inspect, then age the run we just created
        exp = dry()
        assert t14.ops_rc("replay", "--inspect", exp, *base)[0] == 0
        d.events_replay_runs.update_one({"_id": exp}, {"$set": {"expires_at": datetime.now(timezone.utc)
                                                                - timedelta(minutes=1)}})
        rc, out, _ = t14.ops_rc("replay", "--apply", exp, *base)
        assert rc == 3 and out["refused"] == "run_expired", out

        rc, ins, err = t14.ops_rc("replay", "--inspect", run, *base)
        assert rc == 0 and ins["rows_by_plan"]["would_apply"] == [missed], (ins, err)
        assert len(ins["rows_by_plan"]["already_applied"]) == 2
        rc, ap, err = t14.ops_rc("replay", "--apply", run, *base)
        assert rc == 0 and ap["state"] == "applied", (ap, err)
        sends = t14.sink_lines(sink)
        assert len(sends) == 1 and missed in sends[0], sends
        rec = d.events_receipts.find_one({"_id": f"security_notice:{missed}"})
        assert rec and rec["status"] == "applied", rec
        rc, out, _ = t14.ops_rc("replay", "--apply", run, *base)
        assert rc == 3 and out["refused"] == "run_done", out
        assert len(t14.sink_lines(sink)) == 1
        print("apply", ap, "sends", len(sends))
    finally:
        t14.drop(dbn)
