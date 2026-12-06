"""Owner download page: GET /api/v1/export/ and GET /api/v1/export/files/{name}.

Only the five whitelisted files below can be served. The name is a dictionary key, never a path, so
there is no path parsing and no traversal. Files are read at request time, so regenerated bundles
are served fresh. Non-secret documentation only (decision 0003).

Preview hosts only (decision 0003a): `_preview_only()` guards both routes. Every refusal is the same
plain 404 as an unknown route, for every method, so production cannot tell the page exists.
"""
from __future__ import annotations

import hashlib
import html
import re
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse, Response

_PRODUCT = Path(__file__).resolve().parents[3] / "memory" / "product"
ZIP_TYPE = "application/zip"
MD_TYPE = "text/markdown; charset=utf-8"

# name -> (absolute path, content type, short label). Order = page order; the first entry is the primary button.
FILES: dict[str, tuple[Path, str, str]] = {
    "tribe-skills-bundle.zip": (_PRODUCT / "export" / "tribe-skills-bundle.zip", ZIP_TYPE, "Everything, one zip"),
    "START-HERE.md": (_PRODUCT / "START-HERE.md", MD_TYPE, "Start here"),
    "PASTE-PROMPT.md": (_PRODUCT / "PASTE-PROMPT.md", MD_TYPE, "Prompt to paste into a new chat"),
    "MANIFEST.md": (_PRODUCT / "MANIFEST.md", MD_TYPE, "Manifest of every file"),
    "ALL-SKILLS-ONE-FILE.md": (_PRODUCT / "export" / "ALL-SKILLS-ONE-FILE.md", MD_TYPE, "All skills in one file"),
}
TITLE = "Tribe: skills & plan bundle"
INSTRUCTION = "Download the zip, then follow START-HERE.md"
NO_CACHE = {"Cache-Control": "no-store"}

router = APIRouter(prefix="/api/v1/export")

# ---- host guard (decision 0003a; header facts in docs/evidence/utility/U-01c/evidence.md)
PREVIEW_SUFFIX = ".preview.emergentagent.com"  # public preview host, set by the edge in X-Forwarded-Host
PREVIEW_INTERNAL_SUFFIX = ".preview.emergentcf.cloud"  # Host header the preview edge sends to the pod (observed)
LOCAL_HOSTS = {"localhost", "127.0.0.1"}
TEST_LOCAL_FLAG = "export_allow_local_for_tests"  # only ever set on a test app's app.state, never from env
UNTRUSTED_HOST_HEADERS = ("forwarded", "x-original-host")  # passed through from clients by the edge (observed)
ALL_METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
_HOSTNAME = re.compile(r"[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*")


def _host(raw: str | None) -> str | None:
    """Lowercase, strip the port. None for anything ambiguous: empty, lists, junk, bad port, trailing dot."""
    v = (raw or "").strip().lower()
    if not v or "," in v or " " in v:
        return None
    if v.startswith("["):
        end = v.find("]")
        if end < 0 or (v[end + 1:] and not re.fullmatch(r":\d{1,5}", v[end + 1:])):
            return None
        return v[1:end] or None
    host, sep, port = v.partition(":")
    if sep and not re.fullmatch(r"\d{1,5}", port):
        return None
    return host if _HOSTNAME.fullmatch(host) else None


def _under(host: str | None, suffix: str) -> bool:
    return host is not None and host.endswith(suffix) and len(host) > len(suffix)


def preview_host_allowed(request: Request) -> bool:
    """Fail closed. Serve only when the public host is a preview host and nothing contradicts it."""
    h = request.headers
    if any(k in h for k in UNTRUSTED_HOST_HEADERS):
        return False
    hosts, xfhs = h.getlist("host"), h.getlist("x-forwarded-host")
    if len(hosts) > 1 or len(xfhs) > 1:
        return False
    host = _host(hosts[0]) if hosts else None
    if xfhs:  # preferred: the edge overwrites any client value on preview
        xfh = _host(xfhs[0])
        return _under(xfh, PREVIEW_SUFFIX) and (host == xfh or _under(host, PREVIEW_INTERNAL_SUFFIX))
    if host in LOCAL_HOSTS:
        return getattr(request.app.state, TEST_LOCAL_FLAG, False) is True
    return _under(host, PREVIEW_SUFFIX)


def _preview_only(request: Request) -> None:
    if request.method != "GET" or not preview_host_allowed(request):
        raise HTTPException(status_code=404, detail="Not Found")


def _read(name: str) -> bytes | None:
    path = FILES[name][0]
    try:
        return path.read_bytes()
    except FileNotFoundError:
        return None


def _size(n: int) -> str:
    return f"{n / 1024:.1f} KB ({n:,} bytes)" if n >= 1024 else f"{n} bytes"


def _entry(name: str, primary: bool) -> str:
    data = _read(name)
    label = html.escape(FILES[name][2])
    safe = html.escape(name)
    if data is None:
        return f'<div class="item missing"><b>{safe}</b><span class="meta">not available right now</span></div>'
    meta = f'<span class="meta">{_size(len(data))}</span><code>SHA-256 {hashlib.sha256(data).hexdigest()}</code>'
    cls = "btn primary" if primary else "btn"
    return (f'<div class="item"><a class="{cls}" href="/api/v1/export/files/{safe}" download>'
            f'{"Download " if primary else ""}{safe}</a><span class="label">{label}</span>{meta}</div>')


_CSS = """
*{box-sizing:border-box}body{margin:0;background:#f6f5f2;color:#1b1b1b;font:16px/1.5 -apple-system,
BlinkMacSystemFont,"Segoe UI",sans-serif}main{max-width:560px;margin:0 auto;padding:32px 20px 48px}
h1{font-size:24px;line-height:1.25;margin:0 0 8px}p{margin:0 0 24px;color:#444}.item{background:#fff;
border:1px solid #e3e1db;border-radius:12px;padding:16px;margin:0 0 12px;display:flex;flex-direction:column;
gap:6px}.btn{display:block;text-align:center;padding:12px 16px;border-radius:10px;border:1px solid #1b1b1b;
color:#1b1b1b;text-decoration:none;font-weight:600;min-height:48px;word-break:break-all}.primary{background:#1b1b1b;
color:#fff;font-size:18px;padding:16px}.label{font-weight:600}.meta{color:#555;font-size:14px}code{font:12px/1.4
ui-monospace,Menlo,monospace;color:#555;word-break:break-all}.missing{opacity:.6}h2{font-size:15px;
margin:24px 0 12px;color:#555;font-weight:600}
"""


@router.api_route("", methods=ALL_METHODS, include_in_schema=False)
async def export_no_slash(request: Request) -> Response:
    """U-01d: own the no-slash path so the framework never answers 307 on non-preview hosts."""
    _preview_only(request)
    return RedirectResponse("/api/v1/export/", status_code=307)  # relative: keeps the public scheme and host


@router.api_route("/", methods=ALL_METHODS, response_class=HTMLResponse)
async def export_page(request: Request) -> HTMLResponse:
    _preview_only(request)
    names = list(FILES)
    body = (f"<h1>{html.escape(TITLE)}</h1><p>{html.escape(INSTRUCTION)}.</p>"
            + _entry(names[0], primary=True)
            + "<h2>Single files</h2>" + "".join(_entry(n, primary=False) for n in names[1:]))
    page = (f'<!doctype html><html lang="en"><head><meta charset="utf-8">'
            f'<meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<meta name="robots" content="noindex"><title>{html.escape(TITLE)}</title>'
            f"<style>{_CSS}</style></head><body><main>{body}</main></body></html>")
    return HTMLResponse(page, headers=NO_CACHE)


@router.api_route("/files/{name}", methods=ALL_METHODS)
async def export_file(request: Request, name: str) -> Response:
    _preview_only(request)
    if name not in FILES:  # whitelist lookup only; the name is never used as a path
        raise HTTPException(status_code=404, detail="Not Found")
    data = _read(name)
    if data is None:
        raise HTTPException(status_code=404, detail="Not Found")
    return Response(content=data, media_type=FILES[name][1],
                    headers={"Content-Disposition": f'attachment; filename="{name}"', **NO_CACHE})
