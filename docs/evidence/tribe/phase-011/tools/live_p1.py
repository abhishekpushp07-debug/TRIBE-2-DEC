"""T11-P1 live probe on preview (JRN-1..3, Q-1 against the running server). devhelp-style synthetic account through the
product's own functions (0 sink codes). Prints counts and statuses only: no token, code, cookie or address."""
import asyncio
import json
import sys
import uuid

import httpx

sys.path.insert(0, "/app/backend/e1_tests")
from devhelp import API, auth, run

from modules.identity import accounts, sessions


def account():
    addr = f"t11-p1-live-{uuid.uuid4().hex[:8]}" + chr(64) + "example.invalid"

    async def f(d):
        acc, _ = await accounts.resolve_or_create(d, "email_otp", addr, addr, True)
        i = await sessions.issue(d, acc, "ios")
        return acc.id, i.session_id, i.access_token
    return run(f)


async def main(sid, tok):
    url, key = f"{API}/auth/devices/{sid}", "live-" + uuid.uuid4().hex[:20]
    h = {**auth(tok), "Idempotency-Key": key}
    async with httpx.AsyncClient(timeout=20) as c:
        burst = await asyncio.gather(*[c.patch(url, json={"label": "Live phone"}, headers=h) for _ in range(50)])
        repeats = [await c.patch(url, json={"label": "Live phone"}, headers=h) for _ in range(5)]
        conflict = await c.patch(url, json={"label": "Other"}, headers=h)
        listed = (await c.get(f"{API}/auth/devices", headers=auth(tok))).json()
        plain = [await c.patch(url, json={"label": "Plain"}, headers=auth(tok)) for _ in range(2)]
    return burst, repeats, conflict, listed, plain


def report(sid, burst, repeats, conflict, listed, plain):
    doc = run(lambda d: d.identity_sessions.find_one({"_id": sid}, {"label": 1}))
    first = next(r for r in burst if r.status_code == 200 and "idempotent-replayed" not in r.headers)
    out = {
        "Q-1": {"concurrent": 50, "fresh_effects": sum(1 for r in burst if r.status_code == 200 and
                                                      "idempotent-replayed" not in r.headers),
                "replayed_200": sum(1 for r in burst if r.headers.get("idempotent-replayed") == "true"),
                "in_progress_409": sum(1 for r in burst if r.status_code == 409 and
                                       r.json().get("code") == "idempotency_in_progress" and "retry-after" in r.headers)},
        "JRN-1": {"repeats": [r.status_code for r in repeats],
                  "all_replayed_same_body": all(r.headers.get("idempotent-replayed") == "true" and
                                                r.content == first.content for r in repeats)},
        "JRN-2": {"status": conflict.status_code, "code": conflict.json().get("code"),
                  "label_still_first": [d["label"] for d in listed["devices"]] == ["Live phone"]},
        "JRN-3": {"statuses": [r.status_code for r in plain], "replay_header": any("idempotent-replayed" in r.headers
                                                                                for r in plain),
                  "label_now": doc.get("label") == "Plain"},
    }
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    _, sid, tok = account()
    report(sid, *asyncio.run(main(sid, tok)))
