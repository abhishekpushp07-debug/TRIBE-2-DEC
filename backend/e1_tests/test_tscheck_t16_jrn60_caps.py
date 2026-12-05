"""JRN-60: per-user 429 storage_quota, global 503 storage_paused, 5x surge pause + audited resume, usage has no user id,
ops storage cost by stage."""
import json
import logging
from datetime import datetime, timedelta, timezone
from t16b import _close_clients, ident, rd, stor, bulk, run, signed_in, reserve, jpeg, grant, fetch, uploaded, problem, KB, MB  # noqa: F401
from modules.platform_storage import usage
from tests.test_t16_p4_usage import cap, cli


def test_caps(rd, monkeypatch):
    db, sink, fake = rd
    body = jpeg(4 * KB)

    async def go(c):
        auth = await signed_in(c, sink, "tscheck-t16b-j60c@example.com")
        aid, _ = await uploaded(c, auth, body)
        cap(monkeypatch, user_served_per_day=len(body))
        g = (await grant(c, auth, aid)).json()["read_grant"]
        first = await fetch(c, auth, aid, g)
        user_over = await grant(c, auth, aid)
        cap(monkeypatch, user_served_per_day=10 * MB, global_served_per_day=1)
        glob = await grant(c, auth, aid)
        return aid, first, user_over, glob

    aid, first, uo, gl = run(go)
    assert first.status_code == 200
    problem(uo, 429, "storage_quota"); assert int(uo.headers["retry-after"]) > 0
    problem(gl, 503, "storage_paused")
    owner = db.storage_assets.find_one({"_id": aid})["owner"]
    blob = json.dumps(list(db.storage_usage.find()) + list(db.storage_usage_hourly.find()), default=str)
    assert owner not in blob and "acc_" not in blob


def test_surge_pause_resume_and_cost(rd, monkeypatch, caplog):
    db, sink, fake = rd
    monkeypatch.setattr(usage, "CHECK_EVERY_S", 0.0)
    now = datetime.now(timezone.utc)
    db.storage_usage_hourly.insert_many([{"_id": f"avatar:{usage.hour(now - timedelta(hours=h))}", "purpose": "avatar",
                                          "bytes_served": 60 * MB} for h in range(2, usage.BASELINE_HOURS + 2)])
    db.storage_usage_hourly.insert_one({"_id": f"avatar:{usage.hour(now)}", "purpose": "avatar", "bytes_served": 300 * MB})

    async def go(c):
        auth = await signed_in(c, sink, "tscheck-t16b-j60s@example.com")
        aid, _ = await uploaded(c, auth)
        g = (await grant(c, auth, aid)).json()["read_grant"]
        with caplog.at_level(logging.WARNING):
            f = await fetch(c, auth, aid, g)
            paused = [await fetch(c, auth, aid, g), await grant(c, auth, aid)]
        return aid, f, paused

    aid, f, paused = run(go)
    assert f.status_code == 200
    assert all(r.status_code == 503 and r.json()["code"] == "storage_paused" and not r.content.startswith(b"\xff\xd8")
               for r in paused)
    assert db.storage_audit.count_documents({"kind": "reads_paused"}) == 1
    w = [r for r in caplog.records if "storage reads paused" in r.getMessage()]
    assert len(w) == 1 and "acc_" not in w[0].getMessage() and "@" not in w[0].getMessage()
    rc, out, _ = cli(db.name, "resume", "--purpose", "avatar", "--operator", "tscheck", "--reason", "tscheck_resume")
    assert rc == 0 and json.loads(out)["resumed"] is True

    async def again(c):
        auth = await signed_in(c, sink, "tscheck-t16b-j60s@example.com")
        return await fetch(c, auth, aid, (await grant(c, auth, aid)).json()["read_grant"])
    assert run(again).status_code == 200
    rc, out, _ = cli(db.name, "cost", "--days", "7")
    c = json.loads(out)["avatar"]
    assert rc == 0 and "explained_by" in c and "serve" in c["stages"] and "acc_" not in out and "@" not in out
