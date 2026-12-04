"""T14 JRN-15 / Q-2: kill -9 the replay apply after the effect and before the checkpoint, 5 times, then resume.
It resumes from the last checkpoint with 0 extra sends (at most one send per receipt)."""
from collections import Counter
import json
import time

import t14b

N, KILLS = 40, 5
TTL = "2"  # a short replay lease (test DBs only) so a killed holder's lease lapses quickly


def apply(run, b, *extra):
    """Apply; while the killed process's lease is still live the apply is refused `replay_running`: retry."""
    for _ in range(40):
        rc, out, err = t14b.ops_rc("replay", "--apply", run, *b, "--lease-ttl", TTL, *extra)
        if out.get("refused") != "replay_running":
            return rc, out, err
        time.sleep(0.5)
    return rc, out, err


def test_replay_kill9_after_effect_resumes_with_zero_extra_sends(tmp_path):
    dbn = t14b.harness_name()
    sink = str(tmp_path / "sends.jsonl")
    b = t14b.base(dbn, sink)
    try:
        d = t14b.mdb(dbn)
        accs = t14b.make_accounts(d, N)
        evs = t14b.missed_rows(d, accs)
        run, ins = t14b.dry_and_inspect(dbn, sink)
        assert ins["counts"]["would_apply"] == N, ins["counts"]
        checkpoints = []
        for k in range(KILLS):
            # first run: die at the 1st effect. Later runs: the resumed row re-fires `effect` once (already), so die
            # at the 2nd effect, i.e. after exactly one new send and before its checkpoint.
            rc, out, err = apply(run, b, "--crash-at", "effect", "--crash-after", "1" if k == 0 else "2")
            assert rc == -9, (rc, out, err)
            ck = d.events_replay_runs.find_one({"_id": run})["checkpoint"]
            checkpoints.append(ck)
            assert len(t14b.sink_lines(sink)) == k + 1, (k, len(t14b.sink_lines(sink)))  # one new send per crash
            assert ck == k, (k, ck)  # the checkpoint never passed the crashed row
        rc, out, err = apply(run, b)
        assert rc == 0 and out["state"] == "applied" and out["checkpoint"] == N, (out, err)
        sends = [json.loads(x)["receipt"] for x in t14b.sink_lines(sink)]
        dup = {k: v for k, v in Counter(sends).items() if v > 1}
        assert len(sends) == N and not dup, (len(sends), dup)
        assert set(sends) == {f"security_notice:{e}" for e in evs}
        assert d.events_receipts.count_documents({"status": "applied"}) == N
        print("JRN-15", {"events": N, "kills": KILLS, "checkpoints_at_kill": checkpoints, "sends": len(sends),
                         "extra_sends": len(sends) - N, "results": out["results"]})
    finally:
        t14b.drop(dbn)
