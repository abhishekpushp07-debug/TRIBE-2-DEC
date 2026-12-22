// The web pages as they are built, with the API behind the same origin, as the deployment's rules send them: for the tests of the
// live page and for its measurements (VD-913).
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer, type IncomingMessage, request, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { build } from "../../apps/web/build.ts";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
};
export interface Pages {
  origin: string;
  close: () => Promise<void>;
}
/** `to` is where /api goes at the moment. Without an API there a call ends as it does at the host: 502. */
export async function openPages(port: number, to: { url: string }, watcher = ""): Promise<Pages> {
  const folder = await mkdtemp(join(tmpdir(), "live-pages-"));
  await build(folder, watcher);
  const through = (req: IncomingMessage, res: ServerResponse) => {
    const { method = "GET", headers, url = "/" } = req;
    const ask = request(to.url + url, { method, headers }, (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(res);
    });
    ask.on("error", () => res.writeHead(502).end());
    res.on("close", () => ask.destroy()); // the browser went away, or has its answer
    req.pipe(ask);
  };
  const file = async (path: string, res: ServerResponse) => {
    const name = path.endsWith("/") ? `${path}index.html` : path;
    const body = await readFile(join(folder, name));
    res.writeHead(200, { "content-type": TYPES[extname(name)] ?? "" }).end(body);
  };
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url ?? "/", "http://web");
    if (pathname.startsWith("/api/")) through(req, res);
    else file(pathname, res).catch(() => res.writeHead(404).end());
  });
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  const close = async () => {
    server.close();
    server.closeAllConnections();
    await rm(folder, { recursive: true });
  };
  return { origin: `http://127.0.0.1:${port}`, close };
}
