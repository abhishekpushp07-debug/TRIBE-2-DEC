"""T9-A row 3: JRN-6, REQ-11, Q-6."""
import httpx

from devhelp import API, H, auth, make_account, session_doc


def _shape(r):
    b = r.json()
    b.pop("instance", None)
    return r.status_code, r.headers.get("content-type"), b


def test_no_oracle_across_accounts():
    _, a = make_account("permA", ["ios", "web"])
    _, b = make_account("permB", ["android"])
    (sa, ta), (sa2, _) = a
    (sb, tb), = b
    fake = "ses_01ZZZZZZZZZZZZZZZZZZZZZZZZ"
    with httpx.Client(timeout=30) as c:
        c.patch(f"{API}/auth/devices/{sa}", json={"label": "A phone"}, headers=auth(ta))
        lb = c.get(f"{API}/auth/devices", headers=auth(tb)).json()["devices"]
        assert [d["id"] for d in lb] == [sb]
        for method, kw in (("PATCH", {"json": {"label": "hijack"}}), ("DELETE", {})):
            real = c.request(method, f"{API}/auth/devices/{sa}", headers=auth(tb), **kw)
            made = c.request(method, f"{API}/auth/devices/{fake}", headers=auth(tb), **kw)
            assert real.status_code == 404 and _shape(real) == _shape(made), (_shape(real), _shape(made))
            assert real.headers["content-type"].startswith("application/problem+json")
        assert session_doc(sa)["label"] == "A phone" and session_doc(sa)["revoked_at"] is None
        assert c.get(f"{API}/auth/me", headers=auth(ta)).status_code == 200


def test_flag_off_canonical_404():
    _, a = make_account("flagoff", ["ios", "web"])
    (sa, ta), (sa2, _) = a
    noflag = {"Authorization": f"Bearer {ta}"}
    with httpx.Client(timeout=30) as c:
        ref = c.get(f"{API}/__nonexistent__")
        assert ref.status_code == 404
        refs = _shape(ref)
        cases = [("GET", "/auth/devices", {}), ("GET", "/auth/devices/", {}),
                 ("PATCH", f"/auth/devices/{sa2}", {"json": {"label": "x"}}),
                 ("PATCH", f"/auth/devices/{sa2}", {"content": b"{bad", "headers": {"content-type": "application/json"}}),
                 ("DELETE", f"/auth/devices/{sa2}", {}), ("DELETE", f"/auth/devices/{sa2}/", {}),
                 ("POST", "/auth/devices/signout-others", {}), ("POST", "/auth/devices/signout-others/", {}),
                 ("POST", "/auth/devices", {}), ("PUT", "/auth/devices", {})]
        bad = []
        for m, p, kw in cases:
            hdr = {**noflag, **kw.pop("headers", {})}
            r = c.request(m, f"{API}{p}", headers=hdr, **kw)
            if r.status_code != 404 or _shape(r) != refs:
                bad.append((m, p, r.status_code, r.headers.get("content-type"), r.text[:80]))
        assert not bad, bad
        assert session_doc(sa2)["revoked_at"] is None and session_doc(sa2).get("label") is None
