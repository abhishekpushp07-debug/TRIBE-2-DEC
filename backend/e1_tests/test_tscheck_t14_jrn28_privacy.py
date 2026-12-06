"""T14 JRN-28: privacy scan of the Tribe 14 surfaces. A harness DB is given every T14 artifact (a dead letter, a
discard, a restriction, a replay run, held work, scoped-pause control audit), then it and the preview DB's event
collections, the ops command output and the backend logs are scanned for any email or address fragment, name,
6-digit code, token, cookie or public IP. Only counts and paths are printed, never matched values."""
import ipaddress
import json
import re
import subprocess

import t13
import t14c
from t13 import CWD, PY
from test_tscheck_t13_jrn9_privacy import _walk, test_backend_logs_have_no_pii as _logs  # noqa: F401

COLLS = ["events_dlq", "events_replay_runs", "events_restrictions", "events_control", "events_staged",
         "events_receipts", "events_outbox", "events_leases"]
SIX = re.compile(r"(?<![0-9A-Za-z])\d{6}(?![0-9A-Za-z])")
IPV4 = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")
COOKIE = re.compile(r"(?i)(tribe_|session=|refresh=|csrf)")


def _scan(o, path, hits, frags):
    _walk(o, path, hits)
    if isinstance(o, dict):
        for k, v in o.items():
            _scan_leaf(v, f"{path}.{k}", hits, frags)
    elif isinstance(o, list):
        for v in o:
            _scan_leaf(v, path + "[]", hits, frags)


def _scan_leaf(v, path, hits, frags):
    if isinstance(v, (dict, list)):
        _scan(v, path, hits, frags)
        return
    if not isinstance(v, str):
        return
    if SIX.search(v) and not path.endswith(".holder"):  # holder = <host>:<pid>, a process id, not a code
        hits.append(f"{path}:six_digit")
    if COOKIE.search(v):
        hits.append(f"{path}:cookie")
    for ip in IPV4.findall(v):
        try:
            if ipaddress.ip_address(ip).is_global:
                hits.append(f"{path}:public_ip")
        except ValueError:
            pass
    low = v.lower()
    if any(f in low for f in frags):
        hits.append(f"{path}:address_fragment")


def _frags(d):
    """Local parts and domains of every account address in `d` (domain fragments only when not a test domain)."""
    out = set()
    for a in d.identity_accounts.find({}, {"email": 1, "primary_identity": 1}):
        for e in (a.get("email"), (a.get("primary_identity") or "").partition(":")[2]):
            if e and "@" in e:
                local, _, dom = e.lower().partition("@")
                if len(local) >= 6:
                    out.add(local)
                out.add("@" + dom)
    return out


def _ops(dbn, *a):
    r = subprocess.run([PY, "-m", "modules.platform_events.ops", *a, "--db", dbn], cwd=CWD, capture_output=True,
                       text=True, timeout=120)
    return r.returncode, r.stdout + r.stderr


def test_t14_artifacts_and_ops_output_hold_no_pii():
    from modules.platform_events import ops as eops
    dbn = t14c.harness_name()
    d = t14c.mdb(dbn)
    outputs = []
    try:
        bad, ok = t14c.Provider(fail=True), t14c.Provider()

        async def dead(md):
            accs = await t14c.lock_accounts(md, 3)
            await t14c.relay_all(md)
            await t14c.drive_to_dead(md, bad)
            return accs
        accs = t14c.run_harness(dbn, dead)
        entries = [e["_id"] for e in d.events_dlq.find({}, {"_id": 1})]
        assert len(entries) == 3
        outputs += [_ops(dbn, "dlq", "list", *t14c.OP), _ops(dbn, "dlq", "show", entries[0], *t14c.OP),
                    _ops(dbn, "dlq", "discard", entries[0], *t14c.OP),
                    _ops(dbn, "dlq", "requeue", entries[1], *t14c.OP),
                    _ops(dbn, "restrict", "--entity", accs[2], *t14c.OP)]
        rc, plan, _ = t14c.ops_rc("replay", "--dry-run", "--from=-1d", *t14c.OP, "--db", dbn)
        assert rc == 0 and plan.get("_id"), plan
        outputs += [(0, json.dumps(plan, default=str)), _ops(dbn, "replay", "--inspect", plan["_id"], *t14c.OP)]
        # held work: a hold raced after a send, left unresumed so the staged output stays in place
        fired = {}

        def pause():
            if not fired:
                fired["x"] = eops.set_scope_paused(d, "security_notice@v1", True, "hold", "tscheck-sdet",
                                                   "operator_test")

        async def held(md):
            await t14c.lock_accounts(md, 1)
            await t14c.relay_all(md)
            return await t14c.consume(md, ok, hooks={"sent": pause})
        t14c.run_harness(dbn, held)
        assert d.events_staged.count_documents({"kind": "security_notice:held"}) == 1
        assert d.events_replay_runs.count_documents({}) >= 1 and d.events_restrictions.count_documents({}) == 1
        outputs += [_ops(dbn, "status"), _ops(dbn, "dlq", "check", *t14c.OP)]
        outputs += [_ops(dbn, "resume", "--consumer", "security_notice@v1", *t14c.OP)]

        hits, n = [], 0
        for dbx, frags in ((d, _frags(d)), (t13.db(), _frags(t13.db()))):
            frags = {f for f in frags if f not in ("@resend.dev", "@example.com")} | \
                    {f for f in frags if not f.startswith("@")}
            for c in COLLS:
                for doc in dbx[c].find({}):
                    n += 1
                    _scan({k: v for k, v in doc.items()}, f"{'harness' if dbx is d else 'preview'}.{c}", hits, frags)
        hfr = _frags(d) - {"@resend.dev", "@example.com"}
        ohits = []
        for i, (_, txt) in enumerate(outputs):
            txt = re.sub(r"\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(\.\d+)?", "<ts>", txt)  # microseconds are not codes
            if re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", txt):
                ohits.append(f"ops[{i}]:email")
            if any(f in txt.lower() for f in hfr):
                ohits.append(f"ops[{i}]:address_fragment")
            for m in list(SIX.finditer(txt)) + list(COOKIE.finditer(txt)):
                ohits.append(f"ops[{i}]:" + re.sub(r"\d", "9", txt[max(0, m.start() - 25):m.end() + 5]))
        print(f"JRN-28 scanned {n} docs, {len(outputs)} ops outputs; hits {sorted(set(hits))[:10]} {ohits}")
        assert n > 0 and not hits, sorted(set(hits))[:20]
        assert not ohits, ohits
    finally:
        t14c.drop(dbn)


def test_backend_logs_have_no_pii():
    _logs()
