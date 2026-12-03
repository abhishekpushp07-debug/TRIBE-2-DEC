"""Owner download page: GET /api/v1/export/ and GET /api/v1/export/files/{name}.

Only the five whitelisted files below can be served. The name is a dictionary key, never a path, so
there is no path parsing and no traversal. Files are read at request time, so regenerated bundles
are served fresh. Non-secret documentation only (decision 0003).
"""
from __future__ import annotations

import hashlib
import html
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import HTMLResponse, Response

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


@router.get("/", response_class=HTMLResponse)
async def export_page() -> HTMLResponse:
    names = list(FILES)
    body = (f"<h1>{html.escape(TITLE)}</h1><p>{html.escape(INSTRUCTION)}.</p>"
            + _entry(names[0], primary=True)
            + "<h2>Single files</h2>" + "".join(_entry(n, primary=False) for n in names[1:]))
    page = (f'<!doctype html><html lang="en"><head><meta charset="utf-8">'
            f'<meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<meta name="robots" content="noindex"><title>{html.escape(TITLE)}</title>'
            f"<style>{_CSS}</style></head><body><main>{body}</main></body></html>")
    return HTMLResponse(page, headers=NO_CACHE)


@router.get("/files/{name}")
async def export_file(name: str) -> Response:
    if name not in FILES:  # whitelist lookup only; the name is never used as a path
        raise HTTPException(status_code=404, detail="Not Found")
    data = _read(name)
    if data is None:
        raise HTTPException(status_code=404, detail="Not Found")
    return Response(content=data, media_type=FILES[name][1],
                    headers={"Content-Disposition": f'attachment; filename="{name}"', **NO_CACHE})
