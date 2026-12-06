import json
import subprocess


def test_ops_erasure_status_preview_flag_on_no_email():
    # repo pytests tests/test_t18_p3b*.py are run directly (a nested pytest is refused by the session lock)
    o = subprocess.run(["/root/.venv/bin/python", "-m", "modules.identity.ops", "erasure", "status",
                        "--operator", "tscheck", "--reason", "tscheck-t18"], cwd="/app/backend",
                       capture_output=True, text=True, timeout=60)
    assert "@" not in o.stdout
    j = json.loads(o.stdout)
    assert j["environment"] == "preview" and j["status"]["flag_on"] is True
