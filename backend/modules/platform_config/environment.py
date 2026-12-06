"""Which environment this process is in: one function for the server and the operator CLIs (Tribe 12 R2).

- **The server** runs with `APP_URL` in its process environment, set by the backend program's supervisor entry.
  `environment()` reads exactly that, as it always has.
- **An operator CLI** may run from a plain shell without `APP_URL`. `resolve_for_cli()` looks in the same config, in
  order: the process environment (always wins), `backend/.env`, then the backend program's own `environment=` line
  in the supervisor config (where the running server gets it). The value it finds is exported into the CLI's process,
  so every later `environment()` call agrees. If nothing names preview or production, it refuses with a clear message.
"""
from __future__ import annotations

import configparser
import os
import re
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2]
SUPERVISOR_GLOB = ("/etc/supervisor/conf.d/*.conf", "/etc/supervisor/supervisord.conf")
PROGRAM = "program:backend"


def classify(url: str | None) -> str:
    url = url or ""
    return "preview" if ".preview." in url else ("production" if url else "unknown")


def environment() -> str:
    return classify(os.environ.get("APP_URL"))


def _from_dotenv(path: Path) -> str | None:
    try:
        from dotenv import dotenv_values  # noqa: PLC0415
        return dotenv_values(path).get("APP_URL") or None
    except OSError:
        return None


def _from_supervisor() -> str | None:
    import glob  # noqa: PLC0415
    for pattern in SUPERVISOR_GLOB:
        for f in sorted(glob.glob(pattern)):
            cp = configparser.RawConfigParser(strict=False)
            try:
                cp.read(f)
            except (configparser.Error, OSError):
                continue
            if cp.has_section(PROGRAM) and cp.has_option(PROGRAM, "environment"):
                m = re.search(r'(?:^|,)\s*APP_URL\s*=\s*"([^"]*)"', cp.get(PROGRAM, "environment"))
                if m and m.group(1):
                    return m.group(1)
    return None


def resolve_for_cli() -> tuple[str, str]:
    """(environment, source). Exports APP_URL for this process. Raises SystemExit when the environment is unclear."""
    for source, value in (("process environment", os.environ.get("APP_URL")),
                          ("backend/.env", _from_dotenv(BACKEND / ".env")),
                          ("supervisor program:backend", _from_supervisor())):
        if value:
            env = classify(value)
            if env not in ("preview", "production"):
                break
            os.environ["APP_URL"] = value
            return env, source
    raise SystemExit("refused: can't tell whether this is preview or production. APP_URL isn't in the process "
                     "environment, backend/.env or the backend program's supervisor environment. Set APP_URL to "
                     "this environment's public URL and run again")
