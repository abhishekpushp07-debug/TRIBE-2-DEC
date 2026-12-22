// The web pages as their host serves them: /api goes to the API, everything else is a file of apps/web. And one browser.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { type IncomingMessage, type ServerResponse, createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { type Browser, chromium } from "playwright";

const WEB = join(import.meta.dirname, "../../apps/web");
const TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

/** The pages with their programs compiled, in a folder of their own; what the compiler says when it is not content. */
export function built(): { folder: string; said: string } {
  const folder = mkdtempSync(join(tmpdir(), "web-"));
  cpSync(join(WEB, "public"), folder, { recursive: true });
  const out = join(folder, "legal");
  const tsc = join(WEB, "../../node_modules/.bin/tsc");
  const run = spawnSync(tsc, ["-p", WEB, "--outDir", out], { encoding: "utf8" });
  return { folder, said: run.stdout };
}

function forward(from: IncomingMessage, to: ServerResponse, api: string): void {
  const { method = "GET", url = "", headers } = from;
  const onward = request(new URL(url, api), { method, headers }, (answer) => {
    to.writeHead(answer.statusCode ?? 502, answer.headers);
    answer.pipe(to);
  });
  onward.on("error", () => {
    to.writeHead(502).end();
  });
  from.pipe(onward);
}
async function file(folder: string, path: string, res: ServerResponse): Promise<void> {
  try {
    const name = path.endsWith("/") ? `${path}index.html` : path;
    const body = await readFile(join(folder, name));
    res.writeHead(200, { "content-type": TYPES[extname(name)] ?? "text/plain" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}

export interface Site {
  url: string;
  close: () => Promise<void>;
}
export async function site(folder: string, api: string): Promise<Site> {
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url ?? "/", "http://site.invalid");
    if (pathname.startsWith("/api/")) forward(req, res, api);
    else void file(folder, pathname, res);
  });
  await new Promise<void>((ok) => {
    server.listen(0, "127.0.0.1", ok);
  });
  const at = server.address();
  if (at === null || typeof at === "string") throw new Error("no port");
  const close = async () => {
    server.closeAllConnections();
    await new Promise((ok) => server.close(ok));
    rmSync(folder, { recursive: true, force: true });
  };
  return { url: `http://127.0.0.1:${at.port}`, close };
}

/** The browser of this machine, or the Chrome that the machines of the build have. */
export function browser(): Promise<Browser> {
  const own = join(process.env.PLAYWRIGHT_BROWSERS_PATH ?? "/opt/pw-browsers", "chromium");
  return chromium.launch(existsSync(own) ? { executablePath: own } : { channel: "chrome" });
}
