"""T10-B JRN-12 regression extras: harness read-only exit 0, routes_digest unchanged from T9-C1."""
import subprocess

import httpx
import pytest

T9C1 = "sha256:640c1631ad46403a5286fa2ad18d12454fca8f30c339d104c1f35fe4b6787fed"


def test_routes_digest_unchanged():
    r = httpx.get("http://localhost:8001/api/v1/release")
    from test_tscheck_t13_jrn10_regression import DIGEST, digest_without_storage  # T16 P1: storage routes only
    assert r.status_code == 200 and r.json()["routes_digest"] == DIGEST, r.text[:200]
    assert digest_without_storage()[0] == T9C1


@pytest.mark.quiet_db_subprocess  # T14-R1: the harness run takes the exclusive quiet-db lock itself
def test_harness_read_only_exit_0():
    r = subprocess.run(["/root/.venv/bin/python", "tests/harness/run.py", "--profile", "read-only", "--runs-dir",
                        "/tmp/tscheck_t10b_harness"], cwd="/app/backend", capture_output=True, text=True, timeout=200)
    print([ln for ln in r.stdout.splitlines() if ln.startswith("hygiene")])
    assert r.returncode == 0, (r.stdout + r.stderr)[-500:]
