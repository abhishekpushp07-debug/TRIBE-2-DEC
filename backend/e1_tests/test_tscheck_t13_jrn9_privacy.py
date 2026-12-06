"""T13 JRN-9: privacy scan. Events, the outbox, receipts, lease/control/stage collections, account pending_events,
backend logs and `ops status` output must hold no email, name, OTP code, token, cookie or IP. Only counts and
field names are printed, never matched values."""
import json
import re
import subprocess

import t13

EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
IPV4 = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")
JWT = re.compile(r"eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}")
BANNED_KEYS = {"email", "name", "display_name", "code", "otp", "token", "access_token", "refresh_token", "ticket",
               "cookie", "ip", "ip_address", "user_agent", "csrf_token", "password"}
COLLS = ["events_outbox", "events_receipts", "events_leases", "events_control", "events_staged"]


def _walk(o, path, hits):
    if isinstance(o, dict):
        for k, v in o.items():
            if str(k).lower() in BANNED_KEYS:
                hits.append(f"{path}.{k}:key")
            _walk(v, f"{path}.{k}", hits)
    elif isinstance(o, list):
        for v in o:
            _walk(v, path + "[]", hits)
    elif isinstance(o, str):
        for nm, rx in (("email", EMAIL), ("ip", IPV4), ("jwt", JWT)):
            if rx.search(o):
                hits.append(f"{path}:{nm}")


def test_event_collections_and_pending_events_hold_no_pii():
    d = t13.db()
    hits, n = [], 0
    for c in COLLS:
        for doc in d[c].find({}):
            n += 1
            _walk(doc, c, hits)
    for c in d.list_collection_names():
        for doc in d[c].find({"pending_events": {"$exists": True, "$ne": []}}, {"pending_events": 1, "relay_fence": 1}):
            n += 1
            _walk({k: v for k, v in doc.items() if k != "_id"}, c + ".pending", hits)
    print(f"scanned {n} docs; hits {len(hits)} {sorted(set(hits))[:10]}")
    assert n > 0
    assert not hits, sorted(set(hits))[:20]


def test_ops_status_output_has_no_pii():
    r = subprocess.run([t13.PY, "-m", "modules.platform_events.ops", "status"], cwd=t13.CWD, capture_output=True,
                       text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-300:]
    hits = []
    _walk(json.loads(r.stdout), "status", hits)
    print("ops status keys:", sorted(json.loads(r.stdout))[:12], "hits", hits)
    assert not hits, hits


def test_backend_logs_have_no_pii():
    """App-emitted lines: no full email, OTP, bearer/JWT, cookie. Access lines (uvicorn transport, platform
    supervisor config): the client address must never be a public (end-user) IP, and no auth token may appear in a
    URL. The devices `cursor=c1.<signed>` is an opaque pagination cursor, not a credential, so it is excluded."""
    import ipaddress
    full_email = re.compile(r"[A-Za-z0-9._%+-]{2,}@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
    hits = {}
    for f in ("/var/log/supervisor/backend.out.log", "/var/log/supervisor/backend.err.log"):
        try:
            lines = open(f, errors="replace").read()[-5_000_000:].splitlines()
        except FileNotFoundError:
            continue
        for ln in lines:
            access = re.search(r'"(GET|POST|PATCH|PUT|DELETE|OPTIONS|HEAD) ', ln)
            body = re.sub(r"cursor=[A-Za-z0-9_.-]+", "cursor=<c>", ln)
            checks = [("jwt", JWT), ("bearer", re.compile(r"(?i)bearer\s+\S{12,}")),
                      ("cookie", re.compile(r"(?i)(set-)?cookie:\s*\S+="))]
            if not access:
                checks += [("email", full_email),
                           ("otp", re.compile(r"(?i)\b(code|otp)\b[\"']?\s*[:=]\s*[\"']?\d{6}\b"))]
            for nm, rx in checks:
                if rx.search(body):
                    hits[nm] = hits.get(nm, 0) + 1
            for ip in IPV4.findall(ln):
                try:
                    a = ipaddress.ip_address(ip)
                except ValueError:
                    continue
                if a.is_global:
                    hits["public_ip"] = hits.get("public_ip", 0) + 1
    print("log hits (counts only):", hits)
    assert not hits, hits
