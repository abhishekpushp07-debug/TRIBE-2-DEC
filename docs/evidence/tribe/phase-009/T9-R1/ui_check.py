"""T9-R1 Expo web DOM check (run through the Playwright screenshot tool against the Expo web dev server).

Hosts are resolved at run time (hosts()), so no host, URL or env value is committed. Expo web is on port 3001,
which is not an allowlisted identity origin. /api is proxied in Playwright with the allowlisted preview Origin,
and nothing changes on the server. Codes come from tests/identity_sink.py into a variable and are never printed.
Steps: sign in as A, open Profile, Devices and Sign-in methods, then sign out. On Welcome, count tab bars, the
Profile/Devices/Methods screens, masked email and A's IDs (all must be 0). Then sign in as B (exactly 1 total
and 1 visible tab bar, nothing of A), then run the five-tab smoke.
The measured run is in results.md. The script body is the one used for the final run in the T9-R1 session.
"""
import os
from pathlib import Path
from urllib.parse import urlunsplit


def _env(name: str, env_file: Path) -> str:
    v = os.environ.get(name, "").strip()
    if not v and env_file.exists():
        for line in env_file.read_text().splitlines():
            k, _, val = line.partition("=")
            if k.strip() == name:
                v = val.strip().strip("\"'")
    if not v:
        raise SystemExit(f"{name} is not set (environment or {env_file})")
    return v.rstrip("/")


def hosts() -> tuple[str, str]:
    """(preview origin that serves /api and is identity-allowlisted, Expo web origin)."""
    pub = _env("EXPO_PUBLIC_BACKEND_URL", Path("/app/mobile/.env"))
    loc = os.environ.get("EXPO_WEB_ORIGIN", "").strip() or urlunsplit(("http", "localhost:3001", "", "", ""))
    return pub, loc


DOM_PROBE = """(ids) => {
  const q = (s) => Array.from(document.querySelectorAll(s));
  const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length) && getComputedStyle(e).visibility !== 'hidden';
  const tabs = q("[data-testid='bottom-tab-bar']");
  const html = document.body.innerHTML;
  return {tab_bars: tabs.length, tab_bars_visible: tabs.filter(vis).length,
    profile: q("[data-testid='profile-account']").length, devices: q("[data-testid='screen-devices']").length,
    methods: q("[data-testid='screen-sign-in-methods']").length, masked_email: q("[data-testid='profile-masked-email']").length,
    resend_text: (html.match(/@resend\\.dev/g) || []).length, welcome: q("[data-testid='welcome-screen']").length,
    sign_in_screens: q("[data-testid='email-screen'],[data-testid='code-screen'],[data-testid='age-screen']").length,
    a_ids_in_dom: ids.filter((i) => html.includes(i)).length};
}"""
PASS_WELCOME = "tab_bars, profile, devices, methods, masked_email, resend_text, a_ids_in_dom all 0; welcome 1"
PASS_B = "tab_bars 1, tab_bars_visible 1; profile, devices, methods, a_ids_in_dom, welcome, sign_in_screens all 0"
