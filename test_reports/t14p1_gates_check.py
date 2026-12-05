# T14 P1 gates: in-process routes digest, contract gate, no events/replay route.
import sys
sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
from server import app  # noqa: E402
from modules.platform_api import contract  # noqa: E402
from modules.platform_release import info  # noqa: E402

print("digest", info.route_digest(app))
print("contract", contract.gate())
paths = [getattr(r, "path", "") for r in app.routes]
print("event/replay/restrict routes", [p for p in paths if any(k in p for k in ("event", "replay", "restrict"))])
