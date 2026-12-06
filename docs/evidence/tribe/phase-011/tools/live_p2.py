"""T11-P2 live probe on preview (JRN-4..6 on the running server). devhelp-style synthetic accounts (0 sink codes).
Prints counts and statuses only."""
import base64
import json
import sys

import httpx

sys.path.insert(0, "/app/backend/e1_tests")
from devhelp import API, auth, make_account  # noqa: E402


def legacy(part, ts, sid):
    return base64.urlsafe_b64encode(json.dumps([part, ts, sid]).encode()).decode().rstrip("=")


def main():
    _, a = make_account("t11p2a", ["ios"] * 60)
    _, b = make_account("t11p2b", ["ios"] * 3)
    mine = {sid for sid, _ in a}
    tok_a, tok_b, url = a[0][1], b[0][1], f"{API}/auth/devices"
    with httpx.Client(timeout=20) as c:
        ids, cur, pages, extra = [], None, 0, []
        while True:
            r = c.get(url, params={"limit": 50, **({"cursor": cur} if cur else {})}, headers=auth(tok_a)).json()
            ids += [x["id"] for x in r["devices"]]
            cur, pages = r["next_cursor"], pages + 1
            if not cur:
                break
            first_cursor = cur
            _, more = make_account("t11p2a-x", [])  # unrelated account activity between pages
            extra += more
        other = c.get(url, params={"cursor": first_cursor}, headers=auth(tok_b))
        tampered = c.get(url, params={"cursor": first_cursor[:-2] + ("AA" if first_cursor[-2:] != "AA" else "BB")},
                         headers=auth(tok_a))
        leg = c.get(url, params={"cursor": legacy("n", None, "ses_zzzzzzzz")}, headers=auth(tok_a))
    print(json.dumps({
        "JRN-4": {"sessions": len(mine), "pages": pages, "duplicates": len(ids) - len(set(ids)),
                  "skipped": len(mine - set(ids)), "foreign": len(set(ids) - mine),
                  "codec_cursor": first_cursor.startswith("c1.")},
        "JRN-5": {"other_actor": [other.status_code, other.json().get("code")],
                  "tampered": [tampered.status_code, tampered.json().get("code")]},
        "JRN-6": {"tribe9_cursor": leg.status_code,
                  "foreign_items": len({x["id"] for x in leg.json().get("devices", [])} - mine)},
    }, indent=1))


if __name__ == "__main__":
    main()
