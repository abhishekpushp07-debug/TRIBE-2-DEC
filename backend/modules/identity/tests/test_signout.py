"""Tribe 8 P5 (REQ-19..21, CS-003, JRN-9, Q-3): sign-out revokes requests and realtime connections."""
import pytest  # noqa: E402  T17-R2: the load_isolated marker
import json
import logging
import re
import time

from starlette.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from modules.identity.tests.support import H, MEASURE_DIR, WEB_ORIGIN, app, code_from, ident  # noqa: F401

S, ME, OUT, LIVE = "/api/v1/auth/session", "/api/v1/auth/me", "/api/v1/auth/signout", "/api/v1/auth/live"


def sign_in(tc, sink, email, ip="8.8.8.8", web=False):
    extra = {"x-forwarded-for": ip}
    assert tc.post("/api/v1/auth/email/request", json={"email": email}, headers=extra).status_code == 200
    v = tc.post("/api/v1/auth/email/verify", json={"email": email, "code": code_from(sink[-1])}, headers=extra).json()
    h = {"x-tribe-transport": "cookie", "origin": WEB_ORIGIN} if web else {}
    r = tc.post(S, json={"ticket": v["ticket"], "age_confirmed": True}, headers=h)
    assert r.status_code == 200, r.text
    return r


def bearer(tok):
    return {"authorization": f"Bearer {tok}"}


def open_live(tc, token):
    ws = tc.websocket_connect(LIVE, headers=H).__enter__()
    ws.send_json({"type": "auth", "access_token": token})
    return ws


def closed_code(ws) -> int | None:
    try:
        while True:
            ws.receive_json()
    except WebSocketDisconnect as e:
        return e.code


@pytest.mark.load_isolated  # T17-R2 (D-53): a wall-clock threshold; a neighbour's load must not be measured
def test_sign_out_refuses_requests_closes_socket_and_keeps_other_devices(ident, caplog):
    caplog.set_level(logging.INFO)
    caplog.set_level(logging.DEBUG, logger="identity")
    db, sink, _ = ident
    with TestClient(app(), headers=H) as tc:
        a = sign_in(tc, sink, "Dev@Example.com").json()
        b = sign_in(tc, sink, "dev@example.com").json()  # a second device on the same account
        assert a["account"]["id"] == b["account"]["id"]
        wa, wb = open_live(tc, a["access_token"]), open_live(tc, b["access_token"])
        assert wa.receive_json()["type"] == "ready" and wb.receive_json()["type"] == "ready"
        out = tc.post(OUT, headers=bearer(a["access_token"]))
        t0 = time.perf_counter()
        me_a = tc.get(ME, headers=bearer(a["access_token"]))
        req_ms = (time.perf_counter() - t0) * 1000
        msg = wa.receive_json()
        code = closed_code(wa)
        sock_ms = (time.perf_counter() - t0) * 1000
        assert out.status_code == 200 and out.json() == {"status": "signed_out"}
        assert me_a.status_code == 401 and req_ms < 1000
        assert msg == {"type": "signed_out"} and code == 4401 and sock_ms < 5000
        assert wb.receive_json()["type"] == "epoch"  # the other device re-checked and stays connected
        assert tc.get(ME, headers=bearer(b["access_token"])).status_code == 200
        again = tc.websocket_connect(LIVE, headers=H).__enter__()  # REQ-20: the reconnect is refused
        again.send_json({"type": "auth", "access_token": a["access_token"]})
        assert closed_code(again) == 4401
        assert tc.post("/api/v1/auth/refresh", json={"refresh_token": a["refresh_token"]}).status_code == 401
        wb.close()
    assert db.identity_accounts.find_one()["policy_epoch"] == 1
    secrets_seen = [a["access_token"], a["refresh_token"], b["access_token"], b["refresh_token"]]
    secrets_seen += [code_from(m) for m in sink]
    assert not any(s in caplog.text for s in secrets_seen)
    assert not re.search(r"[A-Za-z0-9._%+-]{2,}@example\.com", caplog.text)  # emails only ever masked


def test_q3_revocation_seconds_5_runs(ident):
    db, sink, _ = ident
    runs = []
    with TestClient(app(), headers=H) as tc:
        for n in range(5):
            s = sign_in(tc, sink, f"q3run{n}@example.com", ip=f"7.7.7.{n}").json()
            ws = open_live(tc, s["access_token"])
            assert ws.receive_json()["type"] == "ready"
            assert tc.post(OUT, headers=bearer(s["access_token"])).status_code == 200
            t0 = time.perf_counter()
            refused = tc.get(ME, headers=bearer(s["access_token"])).status_code == 401
            req_s = time.perf_counter() - t0
            code = closed_code(ws)
            runs.append({"request_refused_s": round(req_s, 3), "socket_closed_s": round(time.perf_counter() - t0, 3),
                         "refused": refused, "close_code": code})
    assert all(r["refused"] and r["close_code"] == 4401 and r["socket_closed_s"] <= 5 for r in runs), runs
    MEASURE_DIR.mkdir(exist_ok=True)
    (MEASURE_DIR / "q3.json").write_text(json.dumps({"runs": runs, "max_s": max(r["socket_closed_s"] for r in runs)}))


def test_web_cookie_socket_and_csrf_on_sign_out(ident):
    db, sink, _ = ident
    with TestClient(app(), headers=H, base_url="https://t") as tc:
        s = sign_in(tc, sink, "webws@example.com", web=True)
        csrf = s.json()["csrf_token"]
        jar = "; ".join(f"{k}={v}" for k, v in s.cookies.items())  # the browser sends the HTTP-only cookie itself
        with tc.websocket_connect(LIVE, headers={**H, "origin": WEB_ORIGIN, "cookie": jar}) as ws:
            assert ws.receive_json()["type"] == "ready"  # the HTTP-only cookie authenticates the socket
        evil = tc.websocket_connect(LIVE, headers={**H, "origin": "https://evil.example.invalid", "cookie": jar}).__enter__()
        evil.send_json({"type": "auth"})
        assert closed_code(evil) == 4401  # a foreign page cannot ride the cookie
        W = {"origin": WEB_ORIGIN}
        assert tc.post(OUT, headers=W).status_code == 403  # no CSRF token
        out = tc.post(OUT, headers={**W, "x-csrf-token": csrf})
        assert out.status_code == 200 and any("tribe_at=" in h and "Max-Age=0" in h for h in out.headers.get_list("set-cookie"))


def test_flags_off_close_the_socket(ident):
    from modules.identity.tests.support import set_flag
    db, _, _ = ident
    for k in ("identity.email_otp", "identity.google"):
        set_flag(db, k, False)
    with TestClient(app(), headers=H) as tc:
        ws = tc.websocket_connect(LIVE, headers=H).__enter__()
        assert closed_code(ws) == 4404
