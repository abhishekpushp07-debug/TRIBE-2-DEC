"""Probe: non-staff caller + malformed Idempotency-Key on staff actions route vs unknown route."""
import sys
sys.path.insert(0, "/app/backend/e1_tests"); sys.path.insert(0, "/app/backend")
import requests, devhelp
from devhelp import API, H, auth
accs = devhelp.make_accounts("t19badkey-", 1); ids = [a[0] for a in accs]; tok = accs[0][1][0][1]
try:
    for k in ("", "short", "x" * 16):
        a = requests.post(f"{API}/safety/cases/case_01ABCDEFGHJKMNPQRSTVWXYZ01/actions", headers={**auth(tok), "Idempotency-Key": k},
                          json={"action": "dismiss", "reason_code": "no_violation", "expected_rev": 1, "expected_profile_rev": 0})
        b = requests.post(f"{API}/safety/nope-route", headers={**auth(tok), "Idempotency-Key": k}, json={})
        s = requests.post(f"{API}/safety/cases/case_01ABCDEFGHJKMNPQRSTVWXYZ01/actions", headers={**H, "Idempotency-Key": k}, json={})
        print(repr(k[:6]), "member actions:", a.status_code, a.json().get("code"), "| unknown route:", b.status_code, "| signed-out:", s.status_code)
finally:
    print("deleted", devhelp.delete_accounts(ids))
