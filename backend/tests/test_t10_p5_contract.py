"""Tribe 10 P5 · CS-156: the contraction gate on a synthetic deprecated field. REQ-21, REQ-22 · JRN-11 · Q-6."""
import asyncio
import dataclasses
import subprocess

import pytest

from modules.platform_schema import contract as ct
from modules.platform_schema import ledger, runner
from modules.platform_schema.spec import Migration
from modules.identity.tests.support import ident  # noqa: F401
from tests.test_t10_p1_schema import _run

FIELD, COLL = "t10_legacy_note", "t10_synth_contract"
M = Migration(id="platform_schema.9300_contract_synthetic_note", kind="contract", collection=COLL,
              description="remove the synthetic deprecated note", removes=(FIELD,), retention_days=30)


@pytest.fixture
def repo(tmp_path):
    subprocess.run(["git", "init", "-q", str(tmp_path)], check=True)
    (tmp_path / "code").mkdir()
    (tmp_path / "code" / "clean.py").write_text("def ok():\n    return 'no deprecated field here'\n")
    return tmp_path


def _approve(repo, suffix=""):
    a = repo / "docs" / "approvals"
    a.mkdir(parents=True, exist_ok=True)
    (a / f"{M.id}{suffix}.md").write_text(f"# Approval: {M.id}{suffix}\nApproved by E3 for the synthetic proof.\n")
    subprocess.run(["git", "-C", str(repo), "add", "-A"], check=True)
    subprocess.run(["git", "-C", str(repo), "-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-qm", "approve"], check=True)


async def _seed(d):
    await d[COLL].drop()
    await d[ct.ARCHIVE].delete_many({})
    await d[ledger.COLL].delete_many({})
    await d[COLL].insert_many([{"_id": f"syn_{i:04d}", "kept": i, **({FIELD: f"note {i}"} if i % 3 else {})} for i in range(300)])
    await ledger.sync(d, (M,))


def test_jrn11_four_refusals_then_contract_then_never_reopened(ident, repo):  # noqa: F811
    roots = (repo / "code",)

    async def f(d):
        await _seed(d)
        out = {}
        out["no_approval"] = await ct.contract(d, M, 0.3, roots, repo)
        _approve(repo)
        out["no_archive"] = await ct.contract(d, dataclasses.replace(M, retention_days=0), 0.3, roots, repo)

        async def one_read():
            await asyncio.sleep(0.1)
            await d[COLL].find_one({FIELD: {"$exists": True}})
        res = await asyncio.gather(ct.contract(d, M, 0.6, roots, repo), one_read())
        out["runtime_read"] = res[0]
        (repo / "code" / "still.py").write_text(f"def show(doc):\n    return doc.get('{FIELD}')\n")
        out["code_ref"] = await ct.contract(d, M, 0.3, roots, repo)
        intact = await d[COLL].count_documents({FIELD: {"$exists": True}})
        (repo / "code" / "still.py").unlink()
        out["ok"] = await ct.contract(d, M, 0.3, roots, repo)
        out["left"] = await d[COLL].count_documents({FIELD: {"$exists": True}})
        out["archive"] = [a async for a in d[ct.ARCHIVE].find({"migration": M.id})]
        out["kept_untouched"] = await d[COLL].count_documents({"kept": {"$exists": True}})
        out["again"] = await ct.contract(d, M, 0.3, roots, repo)
        out["run"] = await runner.run_one(d, M)
        out["resume"] = await runner.resume(d, M)
        out["restore_unapproved"] = await ct.restore(d, M, repo)
        out["still_left"] = await d[COLL].count_documents({FIELD: {"$exists": True}})
        out["rec"] = await ledger.get(d, M.id)
        _approve(repo, ".restore")
        out["restore"] = await ct.restore(d, M, repo)
        out["after_restore"] = await d[COLL].count_documents({FIELD: {"$exists": True}})
        out["intact_while_blocked"] = intact
        await d["system.profile"].drop()  # profiling is back off; the worker database is cleaned after each test
        return out
    o = _run(f)
    assert o["no_approval"]["state"] == "blocked" and any(x.startswith("approval: no approval record") for x in o["no_approval"]["missing"])
    assert o["no_archive"]["missing"] == ["archive: no archive retention declared"]
    assert o["runtime_read"]["missing"] == ["zero usage: 1 runtime reads or writes in the window"]
    assert o["code_ref"]["missing"] == ["zero usage: code still references it (1 places)"]
    assert o["intact_while_blocked"] == 200  # every refusal left the data alone
    assert o["ok"]["state"] == "completed" and o["ok"]["archived"] == 200 and o["ok"]["removed"] == 200 and o["left"] == 0
    a = o["archive"][0]
    assert len(o["archive"]) == 200 and a["values"][FIELD].startswith("note ") and "30 days" in a["retention"] and a["retain_until"]
    assert o["kept_untouched"] == 300
    assert o["again"]["refused"] == "not claimable" and o["run"]["skipped"] == o["resume"]["skipped"] == "contract command only"
    assert "no approval record" in o["restore_unapproved"]["refused"] and o["still_left"] == 0
    assert o["rec"]["state"] == "completed" and o["rec"]["notes"]["contracted"] is True
    assert o["restore"]["restored"] == 200 and o["after_restore"] == 200  # only through its own approval


def test_q6_no_contraction_without_all_three_proofs(ident, repo):  # noqa: F811
    """Q-6: across every attempt, a contraction that removed data always had all three proofs on record."""
    async def f(d):
        await _seed(d)
        await ct.contract(d, M, 0.2, (repo / "code",), repo)  # no approval
        _approve(repo)
        await ct.contract(d, M, 0.2, (repo / "code",), repo)
        out = await ledger.get(d, M.id), await d[COLL].count_documents({FIELD: {"$exists": True}})
        await d["system.profile"].drop()
        return out
    rec, left = _run(f)
    p = rec["notes"]["proofs"]
    assert rec["state"] == "completed" and left == 0 and rec["attempt"] == 2
    assert p["approval"]["ok"] and p["retention_days"] == 30 and p["runtime"]["reads_or_writes_naming_field"] == 0
    assert not any(p["static_refs"].values()) and not any(p["consumers"].values())


def test_static_refs_ignore_tests_and_the_platform(tmp_path):
    (tmp_path / "tests").mkdir()
    (tmp_path / "tests" / "t.py").write_text(f"x = '{FIELD}'\n")
    (tmp_path / "live.py").write_text(f"y = d['{FIELD}']\n")
    assert ct.static_refs(FIELD, (tmp_path,)) == [f"{(tmp_path / 'live.py').as_posix()}:1"]
    assert ct.static_refs(FIELD) == []  # the real codebase never names the synthetic field
