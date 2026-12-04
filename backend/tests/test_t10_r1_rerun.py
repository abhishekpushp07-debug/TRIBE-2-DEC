"""Tribe 10 R1: re-running a completed backfill, startup catch-up, the below-target contract proof, and
`--budget-ms 0` in the command line. REQ-11, REQ-13, REQ-21."""
import dataclasses
import json
import subprocess

from modules.identity import migrations as im
from modules.platform_schema import cli, ledger, runner
from modules.platform_schema import contract as ct
from modules.platform_schema.spec import Migration
from modules.identity.tests.support import ident  # noqa: F401
from tests.test_t10_p1_schema import _run
from tests.test_t10_p2_backfill import BF, _fresh

M = dataclasses.replace(BF, window=100)


async def _old_binary_writes(d, n, tag):  # T9-C1 creates accounts without schema_v or the explicit fields
    await d.identity_accounts.insert_many([{"_id": f"acc_T10R1{tag}{i:03d}", "primary_identity": f"email_otp:r1-{tag}{i}@example.com",
                                            "age_state": "AGE_DECLARED", "policy_epoch": 0} for i in range(n)])


def test_rerun_opens_a_new_fenced_attempt_and_keeps_history(ident):  # noqa: F811
    async def f(d):
        await _fresh(d, 500)
        first = await runner.run_one(d, M)
        await _old_binary_writes(d, 6, "A")
        second = await runner.rerun(d, M)
        rec2 = await ledger.get(d, M.id)
        third = await runner.rerun(d, M)  # nothing below target: idempotent
        rec3 = await ledger.get(d, M.id)
        left = await d.identity_accounts.count_documents(runner.pending(M))
        return first, second, rec2, third, rec3, left
    first, second, rec2, third, rec3, left = _run(f)
    assert first["state"] == second["state"] == third["state"] == "completed" and left == 0
    assert rec2["attempt"] == 2 and rec2["counts"] == {"offered": 506, "accepted": 6, "completed": 6, "rejected": 500}
    assert [h["attempt"] for h in rec2["history"]] == [1] and rec2["history"][0]["counts"]["offered"] == 500
    assert rec3["attempt"] == 3 and rec3["counts"]["accepted"] == 0 and [h["attempt"] for h in rec3["history"]] == [1, 2]
    assert rec3["history"][1]["counts"]["completed"] == 6  # the history keeps every attempt's own counts


def test_rerun_refuses_unless_completed_backfill(ident):  # noqa: F811
    async def f(d):
        await _fresh(d, 50)
        planned = await runner.rerun(d, M)
        idx = await runner.rerun(d, next(m for m in im.MIGRATIONS if m.kind == "index" and not m.baseline))
        return planned, idx
    planned, idx = _run(f)
    assert planned["skipped"] == "not completed" and idx["skipped"] == "only a backfill can be rerun"


def test_runner_catches_up_below_target_documents(ident):  # noqa: F811
    async def f(d):
        await _fresh(d, 300)
        await runner.run_one(d, BF)
        idle = await runner.run(d, only=BF.id)  # nothing below target: no new attempt
        a_idle = (await ledger.get(d, BF.id))["attempt"]
        await _old_binary_writes(d, 3, "B")
        caught = await runner.run(d, only=BF.id, auto=True)
        rec = await ledger.get(d, BF.id)
        return idle, a_idle, caught, rec, await d.identity_accounts.count_documents(runner.pending(BF))
    idle, a_idle, caught, rec, left = _run(f)
    assert idle == [] and a_idle == 1
    assert caught[0]["catch_up"] is True and caught[0]["state"] == "completed" and rec["attempt"] == 2 and left == 0
    assert rec["counts"]["completed"] == 3


def test_contract_refused_while_documents_are_below_target(ident, tmp_path):  # noqa: F811
    subprocess.run(["git", "init", "-q", str(tmp_path)], check=True)
    c = Migration(id="identity.9301_contract_probe", kind="contract", collection="identity_accounts", description="x",
                  removes=("t10_legacy_note",), retention_days=30)
    (tmp_path / "docs" / "approvals").mkdir(parents=True)
    (tmp_path / "docs" / "approvals" / f"{c.id}.md").write_text(f"# {c.id}\n")
    subprocess.run(["git", "-C", str(tmp_path), "add", "-A"], check=True)
    subprocess.run(["git", "-C", str(tmp_path), "-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-qm", "a"], check=True)
    (tmp_path / "code").mkdir()

    async def f(d):
        await _fresh(d, 20)
        await ledger.sync(d, (c,))
        out = await ct.contract(d, c, 0.2, (tmp_path / "code",), tmp_path)
        await d["system.profile"].drop()
        return out
    out = _run(f)
    assert out["state"] == "blocked" and any(m.endswith("documents below schema_v 1") for m in out["missing"]), out


def test_cli_budget_ms_zero_is_honoured(monkeypatch, capsys):
    seen = {}

    async def fake(name):
        async def f(d, *a, **kw):
            seen[name] = kw
            return []
        return f
    import asyncio
    for name in ("run", "resume", "rerun"):
        monkeypatch.setattr(runner, name, asyncio.run(fake(name)))
    monkeypatch.setattr(cli, "discover", lambda: (M,))
    for argv in (["run", M.id, "--budget-ms", "0"], ["resume", M.id, "--budget-ms", "0"], ["rerun", M.id, "--budget-ms", "0"]):
        assert cli.main(argv) == 0
    assert seen == {"run": {"only": M.id, "budget_ms": 0.0}, "resume": {"budget_ms": 0.0}, "rerun": {"budget_ms": 0.0}}
    assert json.loads(capsys.readouterr().out.strip().splitlines()[-1]) == []
