"""Q-1 / JRN-8 · N-1 in both directions. It replays the Tribe 8-11 API flows as a client fixture against one server.

  python nminus1.py --base <server base URL> --client n     # the current client fixture
  python nminus1.py --base <server base URL> --client n1    # the Tribe 11 (T11-C1) client fixture

Run against the current server (local port 8001) and a T11-C1 worktree server (git worktree at 73ecaa2, local
port 8021, the same APP_URL).

- **N client:** sends `x-tribe-platform` and an `Idempotency-Key`, and requires the response fields in
  `mobile/src/contract/api-use.json`.
- **N-1 client:** sends what the T11-C1 app sent (version and key, no platform header), and requires the fields it read.
- **Accounts:** devhelp-style, made through the product's own functions (0 sink codes). Prints counts and statuses only.
"""
import argparse
import json
import sys
import uuid

import httpx

sys.path.insert(0, "/app/backend/e1_tests")
sys.path.insert(0, "/app/backend")
from devhelp import make_account  # noqa: E402

USE = json.load(open("/app/mobile/src/contract/api-use.json"))
REQ = {(u["method"], u["path"]): u["requires"] for u in USE["uses"]}
A = "/api/v1/auth"


def has(body, field):
    parts, cur = field.split("."), [body]
    for p in parts:
        nxt = []
        for c in cur:
            if p.endswith("[]"):
                nxt += (c or {}).get(p[:-2], []) or []
            elif isinstance(c, dict) and p in c:
                nxt.append(c[p])
            else:
                return False
        cur = nxt
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True)
    ap.add_argument("--client", choices=("n", "n1"), required=True)
    a = ap.parse_args()
    _, sess = make_account(f"t12q1{a.client}", ["ios", "android", "web"])
    (sid, tok), (sid2, _), _ = sess
    base = {"x-tribe-app-version": "1.0.0", **({"x-tribe-platform": "ios"} if a.client == "n" else {})}
    results = []

    def step(name, method, path, tmpl=None, expect=200, token=tok, key=False, **kw):
        h = {**base, "authorization": f"Bearer {token}", **({"Idempotency-Key": "q1-" + uuid.uuid4().hex} if key else {})}
        r = c.request(method, f"{a.base}{path}", headers=h, **kw)
        body = r.json() if r.content else {}
        missing = [f for f in REQ.get((method, tmpl or path), []) if not has(body, f)] if r.status_code == 200 else []
        ok = r.status_code == expect and not missing
        results.append({"flow": name, "status": r.status_code, "ok": ok, **({"missing": missing} if missing else {})})
        return r, body

    with httpx.Client(timeout=20) as c:
        step("profile", "GET", f"{A}/me")
        step("flags", "GET", "/api/v1/flags")
        _, p1 = step("devices page 1", "GET", f"{A}/devices", params={"limit": 1})
        step("devices page 2", "GET", f"{A}/devices", params={"limit": 1, "cursor": p1.get("next_cursor")})
        h_key = "q1-" + uuid.uuid4().hex
        r1 = c.patch(f"{a.base}{A}/devices/{sid}", json={"label": "Q1 phone"},
                     headers={**base, "authorization": f"Bearer {tok}", "Idempotency-Key": h_key})
        r2 = c.patch(f"{a.base}{A}/devices/{sid}", json={"label": "Q1 phone"},
                     headers={**base, "authorization": f"Bearer {tok}", "Idempotency-Key": h_key})
        results.append({"flow": "rename + replay", "status": [r1.status_code, r2.status_code],
                        "ok": r1.status_code == r2.status_code == 200 and r2.headers.get("idempotent-replayed") == "true"})
        step("empty label refused", "PATCH", f"{A}/devices/{sid}", json={"label": ""}, expect=422, key=True)
        step("bad cursor refused", "GET", f"{A}/devices", params={"cursor": "nope"}, expect=400)
        step("end another device", "DELETE", f"{A}/devices/{sid2}", f"{A}/devices/{{session_id}}", key=True)
        step("sign out others", "POST", f"{A}/devices/signout-others", key=True)
        step("methods", "GET", f"{A}/methods")
        step("sign out", "POST", f"{A}/signout", key=True)
        step("signed out", "GET", f"{A}/me", expect=401)
    print(json.dumps({"client": a.client, "base_port": a.base.rsplit(":", 1)[-1], "flows": len(results),
                      "failed": sum(not r["ok"] for r in results), "results": results}, indent=1))


if __name__ == "__main__":
    main()
