"""P5 provider and platform facts: secret NAMES only, OAuth callback shape, region exposure, production public facts.

Never records a value, a full URL or a host name other than the two public production hosts named in REQ-25.
"""
from __future__ import annotations

import os
from pathlib import Path

import httpx
from dotenv import dotenv_values

from .common import OBSERVED, UNKNOWN, capability

REPO = Path(__file__).resolve().parents[3]
PUSHED_SECRETS = Path("/dev/shm/emergent/app.env")  # platform-pushed secrets file sourced by supervisor programs
PRODUCTION_HOSTS = ("tribe-campus.emergent.host", "billpe.ai")
PRODUCTION_PATHS = ("/api/", "/api/openapi.json", "/api/v1/export/", "/api/v1/probe/facts")
MANAGED = {  # integration -> env names its playbook needs (from playbooks / platform brief)
    "object storage (Emergent Object Storage)": ["EMERGENT_LLM_KEY"],
    "email (Emergent-managed Resend)": ["EMERGENT_LLM_KEY"],
    "push (Emergent-managed push)": ["EMERGENT_PUSH_KEY"],
    "Google sign-in (Emergent-managed auth)": [],
}


def _names(path: Path) -> list[str]:
    if not path.exists():
        return []
    return sorted(k for k in dotenv_values(path) if k)


async def run_platform_facts(ctx) -> str:
    env_names = {"backend/.env": _names(REPO / "backend" / ".env"), "mobile/.env": _names(REPO / "mobile" / ".env"),
                 "frontend/.env": _names(REPO / "frontend" / ".env"),
                 "pushed secrets file": _names(PUSHED_SECRETS) if PUSHED_SECRETS.exists() else ["(file absent)"]}
    known = set().union(*map(set, env_names.values())) | set(os.environ)
    integrations = {name: {"needs": need, "missing": [n for n in need if n not in known]} for name, need in MANAGED.items()}
    ctx.extra["platform_facts"] = {"secret_names": env_names, "integrations": integrations}
    capability(ctx, "U-09", "managed integrations present (by name)", OBSERVED,
               f"pushed secrets file has {len(env_names['pushed secrets file'])} name(s); backend/.env names "
               f"{env_names['backend/.env']}; missing per integration: "
               f"{ {k: v['missing'] for k, v in integrations.items()} }",
               facts={"secret_names": env_names})
    capability(ctx, "U-09", "managed email (college OTP)", UNKNOWN,
               "no email integration is configured yet",
               check="Tribe 23: call integration_expert for Emergent-managed email, add the named key, send one "
                     "synthetic email to an owner test inbox")
    capability(ctx, "U-09", "managed push", UNKNOWN, "push works only in a deployed build on a real device",
               check="after deploy + native build: register one test device and receive one content-neutral push")
    capability(ctx, "U-10", "OAuth callback URL shape", OBSERVED,
               "public preview host arrives as X-Forwarded-Host <app>.preview.emergentagent.com (scheme https); "
               "callback shape: https + <app>.preview.emergentagent.com + /api/v1/auth/<provider>/callback; "
               "deploy shape: <app>.emergent.host or the custom domain")
    capability(ctx, "U-10", "OAuth callbacks registered with a provider", UNKNOWN, "no sign-in exists yet",
               check="Tribe 8: register preview and production callbacks; sign in once on each host")
    capability(ctx, "U-12", "database and storage region", UNKNOWN,
               "not exposed: no region in env names, server info or storage responses; edge headers only show the "
               "CDN location near the caller",
               check="ask Emergent support for database and object-storage regions (D-22)")
    capability(ctx, "U-08", "secrets flow preview -> deploy", UNKNOWN, "only reported by the platform brief",
               check="after deploy: Deployment panel -> Secrets lists the backend/.env names (names only)")
    capability(ctx, "U-11", "GitHub export from a reproducible commit", UNKNOWN, "needs the owner's GitHub action",
               check="owner: Save to GitHub, then compare the exported HEAD with git rev-parse HEAD")
    prod = {}
    async with httpx.AsyncClient(timeout=15, follow_redirects=False) as c:
        for host in PRODUCTION_HOSTS:
            for path in PRODUCTION_PATHS:
                try:
                    r = await c.get(f"https://{host}{path}")
                    shape = sorted(r.json()) if "json" in r.headers.get("content-type", "") and r.status_code == 200 \
                        and path.endswith("facts") else None
                    prod[f"{host}{path}"] = {"status": r.status_code, **({"keys": shape} if shape else {})}
                except (httpx.HTTPError, ValueError) as e:
                    prod[f"{host}{path}"] = {"status": f"unreachable ({type(e).__name__})"}
    ctx.extra["production_public"] = prod
    facts_live = any(v.get("keys") == ["db_topology", "transactions"] for k, v in prod.items() if k.endswith("facts"))
    capability(ctx, "U-22", "production facts via public URLs", OBSERVED,
               "statuses " + "; ".join(f"{k} {v['status']}" for k, v in prod.items()), facts=prod)
    capability(ctx, "U-22", "deployed database topology and transactions via /api/v1/probe/facts",
               OBSERVED if facts_live else UNKNOWN,
               "facts route answers on production" if facts_live else "route not deployed yet (production runs "
               "an older commit)", check="" if facts_live else
               "after the next deploy: GET /api/v1/probe/facts on both production hosts; expect exactly "
               "db_topology and transactions")
    return f"{sum(len(v) for v in env_names.values())} secret names (no values); production statuses recorded"
