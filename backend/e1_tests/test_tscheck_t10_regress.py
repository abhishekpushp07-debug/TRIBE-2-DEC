"""T10-B JRN-12 regression extras: harness read-only exit 0, routes_digest unchanged from T9-C1."""
import subprocess

import httpx

T9C1 = "sha256:640c1631ad46403a5286fa2ad18d12454fca8f30c339d104c1f35fe4b6787fed"


def test_routes_digest_unchanged():
    r = httpx.get("http://localhost:8001/api/v1/release")
    assert r.status_code == 200 and r.json()["routes_digest"] == T9C1, r.text[:200]


def test_harness_read_only_exit_0():
    r = subprocess.run(["/root/.venv/bin/python", "tests/harness/run.py", "--profile", "read-only", "--runs-dir",
                        "/tmp/tscheck_t10b_harness"], cwd="/app/backend", capture_output=True, text=True, timeout=200)
    print([ln for ln in r.stdout.splitlines() if ln.startswith("hygiene")])
    assert r.returncode == 0, (r.stdout + r.stderr)[-500:]
