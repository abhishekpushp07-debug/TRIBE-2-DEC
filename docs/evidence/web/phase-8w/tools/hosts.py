"""Where the phase-8w checks point, resolved at run time so no host, URL or env value is committed.

Origins come from the process environment first, then from the .env files the apps themselves read
(/app/frontend/.env, /app/mobile/.env). The auth provider is the one the web app sends people to
(frontend/src/features/auth/flow.js, GOOGLE_AUTH), unless TRIBE_AUTH_URL is set.
scrub() swaps every resolved origin for a neutral placeholder; the runners apply it before writing results/."""
import os
import re
from functools import lru_cache
from pathlib import Path
from urllib.parse import quote, urlsplit, urlunsplit

APP = Path("/app")
FLOW_JS = APP / "frontend/src/features/auth/flow.js"


def _origin(scheme: str, netloc: str) -> str:
    return urlunsplit((scheme, netloc, "", "", ""))


def _env(name: str, env_file: str) -> str:
    v = os.environ.get(name, "").strip()
    f = APP / env_file
    if not v and f.exists():
        for line in f.read_text().splitlines():
            k, _, val = line.partition("=")
            if k.strip() == name:
                v = val.strip().strip("\"'")
    if not v:
        raise SystemExit(f"{name} is not set (environment or {f})")
    return v.rstrip("/")


@lru_cache(maxsize=None)
def preview() -> str:
    """The web app on preview (the same origin serves /api)."""
    return _env("REACT_APP_BACKEND_URL", "frontend/.env")


@lru_cache(maxsize=None)
def expo_preview() -> str:
    """The Expo web app on preview."""
    return _env("EXPO_PACKAGER_PROXY_URL", "mobile/.env")


@lru_cache(maxsize=None)
def auth_provider() -> str:
    v = os.environ.get("TRIBE_AUTH_URL", "").strip()
    if not v:
        m = re.search(r"GOOGLE_AUTH\s*=\s*[\"']([^\"']+)[\"']", FLOW_JS.read_text())
        if not m:
            raise SystemExit(f"GOOGLE_AUTH not found in {FLOW_JS} (or set TRIBE_AUTH_URL)")
        v = m.group(1)
    return v.rstrip("/")


def loopback(port: int) -> str:
    return _origin("http", f"127.0.0.1:{port}")


TOOLS_FIXTURE = _origin("https", "aitools.example.org")  # reserved example domain, answered by ctx.route only


def _pairs():
    named = [(expo_preview, "<expo-preview>"), (preview, "<preview>"), (auth_provider, "<auth-provider>")]
    out = []
    for fn, ph in named:
        try:
            out.append((fn(), ph))
        except SystemExit:
            pass
    out.append((TOOLS_FIXTURE, "<tools-fixture>"))
    full = [(v, ph) for v, ph in out] + [(quote(v, safe=""), ph) for v, ph in out]
    bare = [(urlsplit(v).netloc, ph) for v, ph in out] + [(urlsplit(v).netloc.split(".")[0], ph) for v, ph in out[:2]]
    return full + [(v, ph) for v, ph in bare if v]


def scrub(text: str) -> str:
    """Placeholders for every resolved origin (plain and url-encoded), its bare host, and any loopback origin."""
    for v, ph in _pairs():
        text = text.replace(v, ph)
    return re.sub(re.escape(_origin("http", "127.0.0.1")) + r"(?::\d+)?", "<loopback>", text)
