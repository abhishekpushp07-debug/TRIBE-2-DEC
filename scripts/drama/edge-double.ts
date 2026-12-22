// TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): a small local video edge. It checks signatures the way both suppliers
// document it, serves a folder, joins identical misses, takes purges, and reads the block list as the edge function does.
//   node scripts/drama/edge-double.ts <folder>     with the EDGE_* settings of the API and the worker in the environment
import {
  createHash,
  createHmac,
  createPublicKey,
  type KeyObject,
  timingSafeEqual,
  verify,
} from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, join, normalize } from "node:path";

type Settings = Record<string, string | undefined>;
interface Stats {
  hits: number;
  reads: number;
  refused: number;
  purges: number;
}
export interface Edge {
  url: string;
  stats: Stats;
  close: () => Promise<void>;
}
/** The path of the file when the signature holds, else null. */
type Check = (url: URL) => string | null;

const BLOCK_LIST = "edge/blocked.json";
const BLOCK_LIST_MS = 5_000;
const TYPES: Record<string, string> = {
  ".m3u8": "application/vnd.apple.mpegurl",
  ".mp4": "video/mp4",
  ".m4s": "video/iso.segment",
  ".jpg": "image/jpeg",
  ".vtt": "text/vtt",
};
const now = () => Date.now() / 1000;
const fromWeb = (text: string) =>
  Buffer.from(text.replaceAll("-", "+").replaceAll("_", "=").replaceAll("~", "/"), "base64");
const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** "*" is any text and "?" one character, each inside its own section (scheme, host, path, query). */
function matches(pattern: string, value: string): boolean {
  const glob = pattern
    .replace(/[.+^${}()|[\]\\]/gu, "\\$&")
    .replaceAll("*", ".*")
    .replaceAll("?", ".");
  return new RegExp(`^${glob}$`, "su").test(value);
}
function covers(resource: string, base: string, url: URL): boolean {
  const [path = "", ...rest] = resource.split("?");
  const query = rest.length > 0 ? rest.join("?") : path.endsWith("*") ? "*" : "";
  const plain = [...url.searchParams].filter(
    ([k]) => !["Policy", "Signature", "Key-Pair-Id", "Hash-Algorithm"].includes(k),
  );
  const asked = plain.map(([k, v]) => `${k}=${v}`).join("&");
  return path.startsWith(`${base}/`) && matches(path, base + url.pathname) && matches(query, asked);
}
interface Statement {
  Resource: string;
  Condition: { DateLessThan: { "AWS:EpochTime": number } };
}
function cloudFront(base: string, keyId: string, key: KeyObject): Check {
  return (url) => {
    const q = url.searchParams;
    const [policy, signature] = [fromWeb(q.get("Policy") ?? ""), fromWeb(q.get("Signature") ?? "")];
    if (q.get("Key-Pair-Id") !== keyId || q.get("Hash-Algorithm") !== "SHA256") return null;
    if (!verify("sha256", policy, key, signature)) return null;
    const { Statement: list } = JSON.parse(policy.toString("utf8")) as { Statement: Statement[] };
    const [one] = list;
    if (list.length !== 1 || !one || now() >= one.Condition.DateLessThan["AWS:EpochTime"])
      return null;
    return covers(one.Resource, base, url) ? url.pathname : null;
  };
}
function bunny(key: string): Check {
  return (url) => {
    const m =
      /^\/bcdn_token=HS256-([\w-]+)&token_path=([^&/]+)((?:&[\w-]+=[^&/]*)*)&expires=(\d+)(\/.*)$/u.exec(
        url.pathname,
      );
    if (!m) return null;
    const [, token = "", scope = "", more = "", expires = "", path = ""] = m;
    const allowed = decodeURIComponent(scope);
    const want = createHmac("sha256", key)
      .update(`${allowed}${expires}token_path=${allowed}${decodeURIComponent(more)}`)
      .digest("base64url");
    return same(token, want) && now() < Number(expires) && path.startsWith(allowed) ? path : null;
  };
}

/** The folders a purge names, or null when its login is wrong. */
async function purged(req: IncomingMessage, url: URL, env: Settings): Promise<string[] | null> {
  let body = "";
  for await (const part of req) body += String(part);
  if (env.EDGE_SUPPLIER === "bunny") {
    if (req.headers.accesskey !== env.EDGE_PURGE_SECRET) return null;
    return [new URL(url.searchParams.get("url") ?? "").pathname];
  }
  const target = `/2020-05-31/distribution/${env.EDGE_PURGE_TARGET ?? ""}/invalidation`;
  if (url.pathname !== target || !signedByAws(req, body, env)) return null;
  return [...body.matchAll(/<Path>([^<]+)<\/Path>/gu)].map((m) => m[1] ?? "");
}
function signedByAws(req: IncomingMessage, body: string, env: Settings): boolean {
  const time = String(req.headers["x-amz-date"]);
  const scope = `${time.slice(0, 8)}/us-east-1/cloudfront/aws4_request`;
  const hash = (text: string) => createHash("sha256").update(text).digest("hex");
  const mac = (key: string | Buffer, text: string) =>
    createHmac("sha256", key).update(text).digest();
  const canonical = `POST\n${req.url ?? ""}\n\ncontent-type:${String(req.headers["content-type"])}\nhost:${String(req.headers.host)}\nx-amz-date:${time}\n\ncontent-type;host;x-amz-date\n${hash(body)}`;
  let key: string | Buffer = `AWS4${env.EDGE_PURGE_SECRET ?? ""}`;
  for (const step of scope.split("/")) key = mac(key, step);
  const want = mac(key, `AWS4-HMAC-SHA256\n${time}\n${scope}\n${hash(canonical)}`).toString("hex");
  return String(req.headers.authorization).endsWith(
    `Credential=${env.EDGE_PURGE_KEY_ID ?? ""}/${scope}, SignedHeaders=content-type;host;x-amz-date, Signature=${want}`,
  );
}

function checker(env: Settings): Check {
  const key = env.EDGE_SIGNING_KEY ?? "";
  if (env.EDGE_SUPPLIER === "bunny") return bunny(key);
  return cloudFront(
    env.EDGE_BASE_URL ?? "",
    env.EDGE_KEY_ID ?? "",
    createPublicKey(key.replaceAll("\\n", "\n")),
  );
}

/**
 * The edge function's part: a line of the block list wins over a good signature. A pass is named by its number, which only
 * passes have, so a line for a shared free address never touches a holder. The list is read again every few seconds.
 */
function blocker(folder: string): (url: URL, path: string) => Promise<boolean> {
  let list: Record<string, number> = {};
  let read = 0;
  return async (url, path) => {
    if (performance.now() - read > BLOCK_LIST_MS || read === 0) {
      read = performance.now();
      const text = await readFile(join(folder, BLOCK_LIST), "utf8").catch(() => "{}");
      list = JSON.parse(text) as Record<string, number>;
    }
    const [, , drama = "", pack = ""] = path.split("/");
    const number = /[?&]v=([0-9a-f]+)/u.exec(url.href)?.[1];
    const names = [`drama:${drama}`, `package:${pack}`, number ? `pass:${number}` : `free:${pack}`];
    return names.some((name) => (list[name] ?? 0) > now());
  };
}

/** `env` is the same set of EDGE_* values the API and the worker get; the edge listens at EDGE_BASE_URL. */
export async function startEdge(env: Settings, folder: string): Promise<Edge> {
  const stats: Stats = { hits: 0, reads: 0, refused: 0, purges: 0 };
  const cache = new Map<string, Promise<Buffer | null>>();
  const check = checker(env);
  const blocked = blocker(folder);
  const base = env.EDGE_BASE_URL ?? "";

  const load = (path: string): Promise<Buffer | null> => {
    const known = cache.get(path);
    if (known) {
      stats.hits++;
      return known;
    }
    stats.reads++;
    const read = readFile(join(folder, normalize(path))).catch(() => null);
    cache.set(path, read);
    void read.then((file) => file ?? cache.delete(path));
    return read;
  };
  const purge = async (req: IncomingMessage, res: ServerResponse, url: URL) => {
    const folders = await purged(req, url, env);
    if (!folders) return void res.writeHead(403).end();
    stats.purges++;
    for (const key of cache.keys()) if (folders.some((f) => matches(f, key))) cache.delete(key);
    res.writeHead(201).end();
  };
  const serve = async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(base + (req.url ?? "/"));
    if (req.method === "POST") return purge(req, res, url);
    const path = check(url);
    if (path === null || !path.startsWith("/p/") || (await blocked(url, path))) {
      stats.refused++;
      return void res.writeHead(403).end();
    }
    const file = await load(path);
    if (!file) return void res.writeHead(404).end();
    res
      .writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" })
      .end(file);
  };
  const server = createServer((req, res) => {
    serve(req, res).catch(() => res.writeHead(403).end());
  });
  const { hostname, port } = new URL(base);
  await new Promise<void>((ok) => server.listen(Number(port), hostname, ok));
  const close = () =>
    new Promise<void>((ok) => {
      server.close(() => {
        ok();
      });
      server.closeAllConnections();
    });
  return { url: base, stats, close };
}

if (import.meta.main) {
  const edge = await startEdge(process.env, process.argv[2] ?? ".");
  console.log(`edge at ${edge.url}`);
}
