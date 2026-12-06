"""T20 H2 (REQ-158, REQ-159; JRN-114; the D-77 gap): `schema recover` for a migration stuck at `running`.

A runner that dies mid-backfill leaves its record at `running` with a checkpoint. `recover` moves it to `paused`
only when the runner lease has expired, writes one IDs-only `schema_audit` row, and `resume` then finishes it from
the checkpoint under a new fenced attempt. A live lease or any other state is refused and nothing changes."""
import dataclasses
from datetime import datetime, timedelta, timezone

from modules.identity.tests.support import ident  # noqa: F401
from modules.platform_schema import cli, ledger, runner, startup
from tests.test_t10_p1_schema import _run
from tests.test_t10_p2_backfill import BF, _fresh

M = dataclasses.replace(BF, window=100)


def _now():  # per call: a module-level time goes stale over a long suite run
    return datetime.now(timezone.utc)


async def _stuck(d, lease_until):
    """One real window, then the runner 'dies': the record is put back at `running` as a dead runner leaves it."""
    await _fresh(d, 300)
    first = await runner.run_one(d, M, budget_ms=0.0)  # pauses itself after its first window, checkpoint kept
    assert first["state"] == "paused" and first["checkpoint"]
    await d[ledger.COLL].update_one({"_id": M.id}, {"$set": {"state": "running"}})
    await d[startup.LEASE].replace_one({"_id": "runner"}, {"holder": "dead:1", "until": lease_until, "at": _now()},
                                       upsert=True)
    return await ledger.get(d, M.id)


def test_jrn114_expired_lease_is_recovered_audited_and_resumes_to_completed(ident):  # noqa: F811
    async def f(d):
        stuck = await _stuck(d, _now() - timedelta(minutes=5))
        out = await ledger.recover(d, M.id, "ops-test", "runner died in a reload")
        rec = await ledger.get(d, M.id)
        late = await ledger.advance(d, M.id, stuck["attempt"], checkpoint="zzz")  # the dead attempt is fenced off
        audit = [a async for a in d[ledger.AUDIT].find({}, {"_id": 0})]
        done = await runner.resume(d, M)
        left = await d.identity_accounts.count_documents(runner.pending(M))
        return stuck, out, rec, late, audit, done, left, await ledger.get(d, M.id)
    stuck, out, rec, late, audit, done, left, final = _run(f)
    assert out["state"] == "paused" and out["recovered_attempt"] == stuck["attempt"] and out["checkpoint"] == stuck["checkpoint"]
    assert rec["state"] == "paused" and rec["checkpoint"] == stuck["checkpoint"] and rec["notes"]["paused_by"]["signal"] == "recover"
    assert late is False
    assert len(audit) == 1 and set(audit[0]) == {"at", "kind", "migration", "attempt", "operator", "reason"}
    assert audit[0]["kind"] == "recover" and audit[0]["migration"] == M.id and "@" not in str(audit[0])
    assert done["state"] == "completed" and left == 0 and final["attempt"] == stuck["attempt"] + 1
    assert final["counts"]["offered"] >= 300  # the resumed attempt went on from the checkpoint


def test_jrn114_live_lease_and_other_states_are_refused_with_no_change(ident):  # noqa: F811
    async def f(d):
        live = await _stuck(d, _now() + timedelta(minutes=2))
        r_live = await ledger.recover(d, M.id, "ops-test", "should refuse")
        after_live = await ledger.get(d, M.id)
        await d[startup.LEASE].update_one({"_id": "runner"}, {"$set": {"until": _now() - timedelta(minutes=5)}})
        await d[ledger.COLL].update_one({"_id": M.id}, {"$set": {"state": "completed"}})
        completed = await ledger.get(d, M.id)
        r_done = await ledger.recover(d, M.id, "ops-test", "should refuse")
        after_done = await ledger.get(d, M.id)
        r_none = await ledger.recover(d, "no.such.migration", "ops-test", "should refuse")
        return live, r_live, after_live, completed, r_done, after_done, r_none, await d[ledger.AUDIT].count_documents({})
    live, r_live, after_live, completed, r_done, after_done, r_none, audits = _run(f)
    assert r_live == {"id": M.id, "refused": "run lease is live", "state": "running"} and after_live == live
    assert r_done["refused"] == "not running" and r_done["state"] == "completed" and after_done == completed
    assert r_none["refused"] == "not running" and r_none["state"] == "unrecorded"
    assert audits == 0


class _NoDb:
    """The command line's wiring only (the DB behaviour is proven above): no real client in this test."""
    def __init__(self, url, **kw):
        pass

    def __getitem__(self, name):
        return None

    def close(self):
        pass


def test_cli_recover_wiring_and_exit_codes(monkeypatch, capsys):
    monkeypatch.setattr(cli, "AsyncIOMotorClient", _NoDb)
    seen = []

    async def fake(d, mid, operator, reason):
        seen.append((mid, operator, reason))
        return {"id": mid, "state": "paused"} if mid == M.id else {"id": mid, "refused": "not running"}
    monkeypatch.setattr(ledger, "recover", fake)
    assert cli.main(["recover", M.id, "--operator", " ops-test ", "--reason", "runner died"]) == 0
    assert '"state": "paused"' in capsys.readouterr().out and seen == [(M.id, "ops-test", "runner died")]
    other = next(m.id for m in runner.discover() if m.id != M.id)
    assert cli.main(["recover", other, "--operator", "ops-test", "--reason", "r"]) == 1
    assert '"refused": "not running"' in capsys.readouterr().out
    assert cli.main(["recover", "no.such", "--operator", "ops-test", "--reason", "r"]) == 1
    assert '"refused": "unknown migration"' in capsys.readouterr().out
    assert cli.main(["recover", M.id, "--operator", "ops-test", "--reason", "x@y"]) == 2
    assert cli.main(["recover", M.id, "--operator", " ", "--reason", "r"]) == 2 and len(seen) == 2
