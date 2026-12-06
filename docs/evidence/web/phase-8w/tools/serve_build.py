"""Serves a production build of /app/frontend for the checks: static files with an SPA fallback, and /api/* proxied
to the local backend (same origin, like production). Usage: python tools/serve_build.py <build dir> <port>"""
import http.server
import sys
import urllib.error
import urllib.request
from pathlib import Path

from hosts import loopback

ROOT = Path(sys.argv[1]).resolve()
PORT = int(sys.argv[2])
BACKEND = loopback(8001)


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def log_message(self, *a):
        pass

    def _proxy(self):
        body = self.rfile.read(int(self.headers.get("content-length") or 0)) or None
        headers = {k: v for k, v in self.headers.items() if k.lower() not in ("host", "content-length")}
        req = urllib.request.Request(BACKEND + self.path, data=body, headers=headers, method=self.command)
        try:
            res = urllib.request.urlopen(req, timeout=20)
        except urllib.error.HTTPError as e:
            res = e
        data = res.read()
        self.send_response(res.status)
        for k, v in res.headers.items():
            if k.lower() not in ("transfer-encoding", "connection", "content-length"):
                self.send_header(k, v)
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.startswith("/api/"):
            return self._proxy()
        if not (ROOT / self.path.split("?")[0].lstrip("/")).is_file():
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        return self._proxy()

    def end_headers(self):
        if self.path.startswith("/static/"):
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        super().end_headers()


http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
