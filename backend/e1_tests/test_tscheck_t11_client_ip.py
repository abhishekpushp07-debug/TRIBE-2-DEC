"""T11-A · JRN-10 / REQ-16 + T11-R1: trusted client IP (right-most hop) and the campus sign-in ceiling, live (:8001).

The per-IP and per-address windows are pre-filled with this test's own planted rows for a fresh documentation-range
IP / fresh tscheck address, so at most ONE real code email is sent (to a resend.dev test address). No sink codes.
"""
import ast
import inspect
import uuid
from datetime import datetime, timezone

import httpx

import devhelp as dh
from modules.identity import email_otp, routes as id_routes
from modules.platform_api import client_ip
from modules.platform_probe import routes as probe_routes  # noqa: F401  (imports must resolve)

API = dh.API
REQ = f"{API}/auth/email/request"


def plant(kind, value, n):
    key = email_otp.digest("rl", value)

    async def f(d):
        now = datetime.now(timezone.utc)
        r = await d.identity_otp_requests.insert_many([{"kind": kind, "key": key, "at": now, "tscheck": "t11ip"}
                                                       for _ in range(n)])
        return r.inserted_ids
    return dh.run(f)


def cleanup(kind, value):
    key = email_otp.digest("rl", value)
    return dh.run(lambda d: d.identity_otp_requests.delete_many({"kind": kind, "key": key}))


def count(kind, value):
    key = email_otp.digest("rl", value)
    return dh.run(lambda d: d.identity_otp_requests.count_documents({"kind": kind, "key": key}))


def email():
    return f"delivered+tscheck-t11ip-{uuid.uuid4().hex[:8]}@resend.dev"


def test_shared_function_is_rightmost_and_used_everywhere():
    assert client_ip.from_headers("6.6.6.6, 198.51.100.5", "127.0.0.1") == "198.51.100.5"
    assert client_ip.from_headers("1.1.1.1, 2.2.2.2, 198.51.100.5", None) == "198.51.100.5"
    assert client_ip.from_headers(None, "127.0.0.9") == "127.0.0.9"
    src = inspect.getsource(id_routes)
    assert "from modules.platform_api.client_ip import client_ip as shared_client_ip" in src
    assert 'split(",")[0]' not in src.replace(" ", "")
    import subprocess
    g = subprocess.run(["grep", "-rn", "client_ip\\|x-forwarded-for", "/app/backend/modules/platform_probe",
                        "--include=*.py"], capture_output=True, text=True).stdout
    assert "platform_api" in g, g
    print("probe uses:", [l.split(":", 2)[2].strip()[:90] for l in g.splitlines() if "import" in l])


def test_ceiling_300_spoofed_first_hop_charges_trusted_bucket_and_per_address_5():
    campus = f"198.51.100.{uuid.uuid4().int % 200 + 30}"
    try:
        cleanup("ip", campus)
        plant("ip", campus, 299)
        with httpx.Client(timeout=30, headers=dh.H) as c:
            e300 = email()
            r300 = c.post(REQ, json={"email": e300}, headers={"X-Forwarded-For": f"10.1.2.3, {campus}"})
            assert r300.status_code == 200, r300.text[:200]  # the 300th from the campus hop is served (1 real email)
            assert count("ip", campus) == 300
            outs = []
            for spoof in ["10.9.9.9", "203.0.113.77", campus + "1", "evil"]:  # vary the client-chosen first entry
                r = c.post(REQ, json={"email": email()}, headers={"X-Forwarded-For": f"{spoof}, {campus}"})
                outs.append((r.status_code, r.headers.get("retry-after"), r.headers.get("content-type", "")))
            assert all(s == 429 and ra and int(ra) > 0 and ct.startswith("application/problem+json")
                       for s, ra, ct in outs), outs
            assert count("ip", campus) == 300  # refused requests leave nothing charged; spoofed hops never charged
            for spoof in ["10.9.9.9", "203.0.113.77", "evil"]:
                assert count("ip", spoof) == 0, spoof
            # per-address 5/hour unchanged: 5 planted for a fresh address, from a fresh, empty campus hop -> 429
            addr, ip2 = email(), f"198.51.100.{uuid.uuid4().int % 200 + 30}"
            if ip2 == campus:
                ip2 = "198.51.100.250"
            plant("email", email_otp.canonical_email(addr), 5)
            ra = c.post(REQ, json={"email": addr}, headers={"X-Forwarded-For": f"9.9.9.9, {ip2}"})
            assert ra.status_code == 429 and ra.headers.get("retry-after"), ra.text[:200]
        assert (email_otp.MAX_PER_IP, email_otp.MAX_PER_EMAIL) == (300, 5)
        print(f"campus {campus}: 300th -> {r300.status_code}; 301st with 4 spoofed first hops -> {outs}; "
              f"per-address 6th -> {ra.status_code} retry-after={ra.headers.get('retry-after')}")
    finally:
        cleanup("ip", campus)
        if "addr" in locals():
            cleanup("email", email_otp.canonical_email(addr))
