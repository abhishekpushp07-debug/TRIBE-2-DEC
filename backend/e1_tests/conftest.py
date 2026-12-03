import re
import subprocess
import uuid

import httpx
import pytest

API = "http://localhost:8001/api/v1"
PREVIEW_ORIGIN = "https://tribe-campus--4ho1yjy0.expo.preview.emergentagent.com"


def fresh_email(slug: str) -> str:
    return f"delivered+tscheck-{slug}-{uuid.uuid4().hex[:8]}@resend.dev"


def sink_code(email: str) -> str:
    """Issue a code via the preview operator sink. The code is never printed."""
    r = subprocess.run(["/root/.venv/bin/python", "tests/identity_sink.py", "code", email],
                       cwd="/app/backend", capture_output=True, text=True, timeout=60)
    m = re.search(r"code: (\d{6})", r.stdout)
    assert m, f"sink failed rc={r.returncode} err={r.stderr[-200:]}"
    return m.group(1)


def xff() -> dict:
    return {"x-tribe-app-version": "1.0.0", "X-Forwarded-For": f"10.{uuid.uuid4().int % 250}.{uuid.uuid4().int % 250}.{uuid.uuid4().int % 250}"}


def sign_in_native(slug: str) -> dict:
    email = fresh_email(slug)
    code = sink_code(email)
    with httpx.Client(timeout=30) as c:
        v = c.post(f"{API}/auth/email/verify", json={"email": email, "code": code}, headers=xff())
        assert v.status_code == 200, v.text[:200]
        s = c.post(f"{API}/auth/session", json={"ticket": v.json()["ticket"], "age_confirmed": True}, headers=xff())
        assert s.status_code == 200, s.text[:200]
        return s.json()


@pytest.fixture
def api():
    return API
