"""T20 synthetic world helpers on top of t19_world (tscheck accounts only; tokens/emails/references never printed)."""
import re
import subprocess
import uuid

import httpx

import t19_world as w
from t19_world import API, acct, report, case_for, claim, act, mdb, IDS  # noqa: F401

LANES = "L,S0,S1,S2,S3,A"


def ops(*args):
    return subprocess.run(["python", "-m", "modules.safety.ops", *args], cwd="/app/backend",
                          capture_output=True, text=True, timeout=60)


def staff(aid, role, legal=False):
    a = ["staff", "grant", "--account", aid, "--role", role, "--lanes", LANES, "--operator", "E1-tester",
         "--reason", "preview staff test"] + (["--legal"] if legal else [])
    r = ops(*a); assert r.returncode == 0, r.stderr[-300:]


def intake(operator, handle, received_at, instruction="restrict", ref=None):
    return ops("legal", "intake", "--authority", "court", "--reference", ref or f"tscheck-ref-{uuid.uuid4().hex[:6]}",
               "--received-at", received_at, "--verification", "court_portal", "--verifier", operator,
               "--instruction", instruction, "--handle", handle, "--operator", operator, "--reason", "preview legal test")


def release(operator, case_id):
    return ops("legal", "release", "--case", case_id, "--operator", operator, "--reason", "preview legal test done")


def avatar(b):
    import io
    from PIL import Image
    buf = io.BytesIO(); Image.new("RGB", (64, 64), (20, 100, 80)).save(buf, "PNG"); data = buf.getvalue()
    rev = httpx.get(f"{API}/profile/me", headers=b["h"], timeout=30).json()["profile_rev"]
    g = httpx.post(f"{API}/storage/uploads", json={"purpose": "avatar", "content_type": "image/png", "size": len(data)}, headers=b["h"], timeout=30).json()
    httpx.put(f"{API}/storage/uploads/{g['upload_id']}", content=data, timeout=30,
              headers={**b["h"], "content-type": "image/png", "x-upload-grant": g["upload_grant"]})
    a = httpx.post(f"{API}/profile/me/avatar", json={"upload_id": g["upload_id"], "profile_rev": rev}, headers=b["h"], timeout=30)
    assert a.status_code == 200, a.text[:200]
    return httpx.get(f"{API}/profile/me", headers=b["h"], timeout=30).json()["fields"]["avatar"]["value"]["asset_id"]


def unknown404(s):
    return httpx.get(f"{API}/safety/zz-tscheck-unknown-route", headers=s["h"], timeout=30)


def hidden_case(lead_label="L", subj_label="S", photo=False, lead_role="lead"):
    """Report subject, lead claims, hides. Returns (lead, rep, subj, case_id, asset)."""
    lead, rep, subj = acct(lead_label), acct(lead_label + "r"), acct(subj_label)
    asset = avatar(subj) if photo else None
    assert report(rep, subj["handle"], cat="impersonation", note="tscheck evidence note").status_code == 201
    c = case_for(subj["id"])
    staff(lead["id"], lead_role)
    cl = claim(lead).json()["claim"]; assert cl["case_id"] == c["_id"], cl
    j = httpx.get(f"{API}/safety/cases/{c['_id']}", headers=lead["h"], timeout=30).json()
    r = act(lead, c["_id"], "hide_profile", j["rev"], j["subject"]["profile_rev"], reason="impersonation")
    assert r.status_code == 200, r.text[:300]
    return lead, rep, subj, c["_id"], asset


def notices(s):
    return httpx.get(f"{API}/safety/notices/mine", headers=s["h"], timeout=30)


def appeal(s, decision_id, statement="tscheck appeal statement", key=None):
    return httpx.post(f"{API}/safety/appeals", headers={**s["h"], "Idempotency-Key": key or uuid.uuid4().hex},
                      json={"decision_id": decision_id, "statement": statement}, timeout=30)


def cleanup():
    d = mdb(); ids = list(IDS)
    cases = [c["_id"] for c in d.safety_cases.find({"subject": {"$in": ids}}, {"_id": 1})]
    return w.cleanup(), cases
