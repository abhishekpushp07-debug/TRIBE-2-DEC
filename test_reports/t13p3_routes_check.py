# T13 P3: routes digest unchanged, contract gate [], no 'event' route (read-only, in-process)
import sys
sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
import server  # noqa: E402
from modules.platform_release import info  # noqa: E402
from modules.platform_api import contract  # noqa: E402

d = info.route_digest(server.app)
print("digest", d, d == "sha256:640c1631ad46403a5286fa2ad18d12454fca8f30c339d104c1f35fe4b6787fed")
g = contract.gate()
print("gate", g)
ev = [r.path for r in server.app.routes if "event" in getattr(r, "path", "").lower()]
print("event_routes", ev)
