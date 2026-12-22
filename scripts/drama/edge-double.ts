// TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): a small local video edge. It checks signatures the way both suppliers
// document it, serves a folder, joins identical misses, takes purges, and reads the block list as the edge function does.
//   node scripts/drama/edge-double.ts <folder> [<address of the API>]     with the EDGE_* settings of the API and the worker in
// the environment. With an API behind it the edge also keeps that API's pages (edge-pages.ts).
import { createHmac, createPublicKey, type KeyObject, timingSafeEqual, verify } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, normalize } from "node:path";
import { hitHeader, type Pages, pagesOf } from "./edge-pages.ts";
import { purged, purger, type Settings } from "./purge-double.ts";

interface Stats {
  hits: number;
  reads: number;
  refused: number;
  purges: number;
}
export interface Edge {
  url: string;
  stats: Stats;
  /** What it did with the pages of the API behind it, if there is one. */
  pages: Pages["stats"] | undefined;
  /** From now on a purge is taken but not finished, as at CloudFront; what comes back finishes them all. */
  hold: () => () => void;
  close: () => Promise<void>;
}
/** What a good signature opens: the path of the file, and the number of the pass when the signed part names one. */
interface Signed {
  path: string;
  number: string | null;
}
type Check = (url: URL) => Signed | null;

/** The files of episodes, and the pages behind the age pass: all else is shut, and so is a name with anything odd in it. */
const OPEN = /^\/(?:p|api\/v1\/grown)(?:\/[\w-]+(?:\.[\w-]+)?)+$/u;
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
/** One value inside parsed JSON as text, "" when it is not there. */
function textAt(value: unknown, ...path: (string | number)[]): string {
  let at: unknown = value;
  for (const key of path) at = typeof at === "object" && at !== null ? Reflect.get(at, key) : "";
  return typeof at === "string" || typeof at === "number" ? String(at) : "";
}
/** Null when there is no such file; any other failure is a fault of the double. */
async function readOrNull(path: string): Promise<Buffer | null> {
  try {
    return await readFile(path);
  } catch (error) {
    if (["ENOENT", "ENOTDIR", "EISDIR"].includes(textAt(error, "code"))) return null;
    throw error;
  }
}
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
/**
 * The number out of the values the signature was checked over, or null for a shared free address. A "v" that is not one plain
 * number of 16 hex characters, or that stands where nothing signed it, makes the whole address bad: it never passes for a free one.
 */
function numbered(path: string, values: readonly string[], signed = true): Signed | null {
  const [first, ...more] = values.filter((value) => /^(?:v|%76)(?:=|$)/iu.test(value));
  if (first === undefined) return { path, number: null };
  if (!signed || more.length > 0) return null;
  const number = /^v=([0-9a-f]{16})$/u.exec(first)?.[1];
  return number === undefined ? null : { path, number };
}
const OWN = /^(?:Policy|Signature|Key-Pair-Id|Hash-Algorithm)=/u;
/** CloudFront compares the address as it was sent, undecoded. The signature of a free address covers any query. */
function covered(resource: string, base: string, url: URL): Signed | null {
  const [path = "", query = path.endsWith("*") ? "*" : ""] = resource.split("?");
  const values = url.search
    .slice(1)
    .split("&")
    .filter((value) => !OWN.test(value));
  const inside = path.startsWith(`${base}/`) && matches(path, base + url.pathname);
  if (!inside || !matches(query, values.join("&"))) return null;
  return numbered(url.pathname, values, query !== "*");
}
function cloudFront(base: string, keyId: string, key: KeyObject): Check {
  return (url) => {
    const q = url.searchParams;
    const given = (name: string) => q.get(name) ?? "";
    const policy = fromWeb(given("Policy"));
    const ours = given("Key-Pair-Id") === keyId && given("Hash-Algorithm") === "SHA256";
    if (!ours || !verify("sha256", policy, key, fromWeb(given("Signature")))) return null;
    const said: unknown = JSON.parse(policy.toString("utf8"));
    const one = (...path: string[]) => textAt(said, "Statement", 0, ...path);
    const alive = now() < Number(one("Condition", "DateLessThan", "AWS:EpochTime"));
    const single = textAt(said, "Statement", "length") === "1";
    if (!single || !alive) return null;
    return covered(one("Resource"), base, url);
  };
}
/** /bcdn_token=HS256-<token>&token_path=<folder>&<more signed values>&expires=<second>/<path> */
const SIGNED =
  /^\/bcdn_token=HS256-(?<token>[\w-]+)&token_path=(?<scope>[^&/]+)(?<more>(?:&[\w-]+=[^&/]*)*)&expires=(?<expires>\d+)(?<path>\/.*)$/u;
function bunny(key: string): Check {
  return (url) => {
    const part = SIGNED.exec(url.pathname)?.groups;
    if (!part) return null;
    const [allowed, more] = [textAt(part, "scope"), textAt(part, "more")].map(decodeURIComponent);
    const [expires, path] = [textAt(part, "expires"), textAt(part, "path")];
    const want = createHmac("sha256", key)
      .update([allowed, expires, "token_path=", allowed, more].join(""))
      .digest("base64url");
    const good = same(textAt(part, "token"), want) && now() < Number(expires);
    if (!good || !path.startsWith(String(allowed)) || url.search !== "") return null;
    return numbered(path, String(more).split("&"));
  };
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
function blocker(folder: string): (signed: Signed) => Promise<boolean> {
  let list: unknown = {};
  let read = -Infinity;
  return async ({ path, number }) => {
    if (performance.now() - read > BLOCK_LIST_MS) {
      read = performance.now();
      list = JSON.parse(String((await readOrNull(join(folder, BLOCK_LIST))) ?? "{}"));
    }
    const [, , drama = "", pack = ""] = path.split("/");
    const own = number === null ? `free:${pack}` : `pass:${number}`;
    return [`drama:${drama}`, `package:${pack}`, own].some(
      (name) => Number(textAt(list, name)) > now(),
    );
  };
}

/** The path that an address opens: its proof is good, it is written plainly, and no line of the block list names it. Else null. */
function opener(
  env: Settings,
  folder: string,
): (url: URL, asked: string) => Promise<string | null> {
  const [check, blocked] = [checker(env), blocker(folder)];
  return async (url, asked) => {
    const signed = check(url);
    if (!signed || !OPEN.test(signed.path)) return null;
    // A path that the parser had to tidy is refused as it came, not taken for what it became.
    return asked.startsWith(url.pathname) && !(await blocked(signed)) ? signed.path : null;
  };
}

interface Cache {
  load: (path: string) => Promise<Buffer | null>;
  forget: (folders: readonly string[]) => void;
}
/** Identical misses share one read, as at a supplier with request collapsing. */
function cacheOf(folder: string, stats: Stats): Cache {
  const kept = new Map<string, Promise<Buffer | null>>();
  return {
    load: (path) => {
      const known = kept.get(path);
      if (known) {
        stats.hits++;
        return known;
      }
      stats.reads++;
      const read = readOrNull(join(folder, normalize(path)));
      kept.set(path, read);
      void read.then((file) => file ?? kept.delete(path));
      return read;
    },
    forget: (folders) => {
      for (const path of kept.keys()) if (folders.some((f) => matches(f, path))) kept.delete(path);
    },
  };
}

/** Listens at the base address; what comes back closes it, open connections included. */
async function listen(server: Server, base: string): Promise<Edge["close"]> {
  const { hostname, port } = new URL(base);
  await new Promise<void>((ok) => server.listen(Number(port), hostname, ok));
  return () => {
    const closed = new Promise<void>((ok) => {
      server.close(() => {
        ok();
      });
    });
    server.closeAllConnections();
    return closed;
  };
}

/** What needs no proof: every path of the API but the pages behind the age pass. */
const FREE = /^\/api\/(?!v1\/grown\/)/u;
/**
 * `env` is the same set of EDGE_* values the API and the worker get; the edge listens at EDGE_BASE_URL. `api` is the address of
 * the API whose pages it keeps.
 */
export async function startEdge(env: Settings, folder: string, api?: string): Promise<Edge> {
  const stats: Stats = { hits: 0, reads: 0, refused: 0, purges: 0 };
  const cache = cacheOf(folder, stats);
  const opened = opener(env, folder);
  const pages = api === undefined ? undefined : pagesOf(api);
  const base = env.EDGE_BASE_URL ?? "";

  const { hold, take } = purger(cache.forget);

  const purge = async (req: IncomingMessage, url: URL, res: ServerResponse) => {
    const asked = await purged(req, url, env);
    if (!asked) return res.writeHead(403).end();
    stats.purges++;
    const answer = take(asked);
    return res.writeHead(answer === "" ? 400 : 201).end(answer);
  };
  const file = async (path: string, res: ServerResponse) => {
    const { hits } = stats;
    const bytes = await cache.load(path);
    if (!bytes) return res.writeHead(404).end();
    const type = TYPES[extname(path)] ?? "application/octet-stream";
    return res.writeHead(200, { "content-type": type, ...hitHeader(stats.hits > hits) }).end(bytes);
  };
  const serve = async (req: IncomingMessage, res: ServerResponse) => {
    const asked = String(req.url);
    if (pages && FREE.test(asked)) return pages.open(req, res);
    const url = new URL(base + asked);
    if (req.method === "POST") return purge(req, url, res);
    const path = await opened(url, asked);
    if (path?.startsWith("/p/") === true) return file(path, res);
    if (path !== null && pages) return pages.page(path, res, env.EDGE_ORIGIN_KEY);
    stats.refused++;
    return res.writeHead(403).end();
  };
  const server = createServer((req, res) => {
    serve(req, res).catch((error: unknown) => {
      res.writeHead(403).end(String(error)); // closed on a fault, never open
    });
  });
  return { url: base, stats, pages: pages?.stats, hold, close: await listen(server, base) };
}

if (import.meta.main) {
  const edge = await startEdge(process.env, process.argv[2] ?? ".", process.argv[3]);
  console.log(`edge at ${edge.url}`);
}
