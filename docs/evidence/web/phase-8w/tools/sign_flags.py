"""Test fixture: the live preview flags body with overrides, re-signed by the backend's own signing module (the preview
key never leaves the backend process). Prints the signed body as JSON. Preview only.
    /root/.venv/bin/python tools/sign_flags.py aitools.link=true identity.google=false"""
import json
import os
import sys
import urllib.request
from pathlib import Path

BACKEND = Path("/app/backend")
sys.path.insert(0, str(BACKEND))
from dotenv import load_dotenv  # noqa: E402

load_dotenv(BACKEND / ".env")
load_dotenv(BACKEND.parent / "mobile" / ".env")
os.environ.setdefault("APP_URL", os.environ.get("EXPO_PUBLIC_BACKEND_URL", ""))
from modules.platform_flags import signing  # noqa: E402
from modules.platform_flags.guard import environment  # noqa: E402
from hosts import loopback  # noqa: E402

if environment() != "preview":
    sys.exit("refused: preview only")
req = urllib.request.Request(loopback(8001) + "/api/v1/flags", headers={"x-tribe-app-version": "1.0.0"})
payload = json.loads(json.loads(urllib.request.urlopen(req).read())["payload"])
for arg in sys.argv[1:]:
    k, v = arg.split("=")
    payload["flags"][k] = v == "true"
print(json.dumps(signing.sign(json.dumps(payload, sort_keys=True, separators=(",", ":")))))
