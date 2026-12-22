// TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): a small local video edge. It checks signatures the way both suppliers
// document it, runs our own check (apps/edge/check.ts) as the supplier would, serves a folder, joins identical misses and
// takes purges. A path stays as it was sent until the store is asked, and the store follows every dot in it.
//   node scripts/drama/edge-double.ts <folder> [<address of the API>]     with the EDGE_* settings of the API and the worker in
// the environment. With an API behind it the edge also keeps that API's pages (edge-pages.ts).
import { createHmac, createPublicKey, type KeyObject, timingSafeEqual, verify } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { join, normalize } from "node:path";
import { give } from "./edge-answer.ts";
import { hitHeader, type Pages, pagesOf } from "./edge-pages.ts";
import { type Asked, askedOf, type BlockList, packed, running, sha256 } from "./edge-rules.ts";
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
  /** What it did with the pages of the API behind it. */
  pages: Pages["stats"];
  /** From now on a purge is taken but not finished, as at CloudFront; what comes back finishes them all. */
  hold: () => () => void;
  /** From now on our check cannot read its block list; what comes back mends it. */
  unread: () => () => void;
  /** The SHA-256 of our check as it runs here, and the lines that it wrote. */
  rules: () => string;
  log: string[];
  close: () => Promise<void>;
}
export interface Options {
  /** Bytes a second to each phone; without it as fast as it goes. */
  speed?: number;
  /** The address of the API whose pages it keeps; without it a page is a 504, as while the API is away. */
  api?: string;
}
/** What a good signature opens: the path of the file, or null. */
type Check = (asked: Asked, search: string) => string | null;

const BLOCK_LIST = "edge/blocked.json";
const BLOCK_LIST_MS = 5_000;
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
const WORDS = ["Policy", "Signature", "Key-Pair-Id", "Hash-Algorithm"];
/** CloudFront compares the address as it was sent, undecoded. The signature of a free address covers any query. */
function covers(resource: string, address: string, search: string): boolean {
  const [path = "", query = path.endsWith("*") ? "*" : ""] = resource.split("?");
  const values = search.split("&").filter((value) => !WORDS.includes(value.split("=")[0] ?? ""));
  return matches(path, address) && matches(query, values.join("&"));
}
/** The signed words stand in the address or, when one of them is missing there, in the cookies: so a thief may mix the two. */
function cloudFront(base: string, keyId: string, key: KeyObject): Check {
  return ({ uri, querystring, cookies }, search) => {
    const here = WORDS.every((name) => querystring[name]);
    const given = (name: string) =>
      (here ? querystring[name] : cookies[`CloudFront-${name}`])?.value ?? "";
    const policy = fromWeb(given("Policy"));
    const ours = given("Key-Pair-Id") === keyId && given("Hash-Algorithm") === "SHA256";
    if (!ours || !verify("sha256", policy, key, fromWeb(given("Signature")))) return null;
    const said: unknown = JSON.parse(policy.toString("utf8"));
    const one = (...path: string[]) => textAt(said, "Statement", 0, ...path);
    const alive = now() < Number(one("Condition", "DateLessThan", "AWS:EpochTime"));
    const single = textAt(said, "Statement", "length") === "1";
    if (!single || !alive) return null;
    return covers(one("Resource"), base + uri, search) ? uri : null;
  };
}
/** /bcdn_token=HS256-<token>&token_path=<folder>&<more signed values>&expires=<second>/<path> */
const SIGNED =
  /^\/bcdn_token=HS256-(?<token>[\w-]+)&token_path=(?<scope>[^&/]+)(?<more>(?:&[\w-]+=[^&/]*)*)&expires=(?<expires>\d+)(?<path>\/.*)$/u;
const decoded = (text: string) =>
  text.replace(/(?:%[\da-f]{2})+/giu, (code) =>
    Buffer.from(code.replaceAll("%", ""), "hex").toString(),
  );
function bunny(key: string): Check {
  return ({ uri }, search) => {
    const part = SIGNED.exec(uri)?.groups;
    if (!part) return null;
    const [allowed, more] = [decoded(textAt(part, "scope")), decoded(textAt(part, "more"))];
    const [expires, path] = [textAt(part, "expires"), textAt(part, "path")];
    const want = createHmac("sha256", key)
      .update([allowed, expires, "token_path=", allowed, more].join(""))
      .digest("base64url");
    const good = same(textAt(part, "token"), want) && now() < Number(expires);
    if (!good || search !== "") return null;
    return path.startsWith(allowed) ? path : null;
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

interface List extends BlockList {
  broken: boolean;
}
/** The block list as our check sees it. The file is read again every few seconds, and a line ends by itself. */
function listOf(folder: string): List {
  let lines: unknown = {};
  let read = -Infinity;
  const list = {
    broken: false,
    exists: async (name: string) => {
      if (list.broken) throw new Error("the block list is away");
      if (performance.now() - read > BLOCK_LIST_MS) {
        read = performance.now();
        lines = JSON.parse(String((await readOrNull(join(folder, BLOCK_LIST))) ?? "{}"));
      }
      return Number(textAt(lines, name)) > now();
    },
  };
  return list;
}

interface Cache {
  /** A file, null when there is none, and whether it was here already. */
  load: (path: string) => { hit: boolean; file: Promise<Buffer | null> };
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
        return { hit: true, file: known };
      }
      stats.reads++;
      const read = readOrNull(join(folder, normalize(path)));
      kept.set(path, read);
      void read.then((file) => file ?? kept.delete(path));
      return { hit: false, file: read };
    },
    forget: (folders) => {
      for (const path of kept.keys()) if (folders.some((f) => matches(f, path))) kept.delete(path);
    },
  };
}

type Serve = (req: IncomingMessage, res: ServerResponse) => Promise<unknown>;
/** Listens at the base address; what comes back closes it, open connections included. */
async function listen(serve: Serve, base: string): Promise<Edge["close"]> {
  const server = createServer((req, res) => {
    serve(req, res).catch((error: unknown) => {
      console.error("a fault of the edge double:", error);
      res.writeHead(500).end();
    });
  });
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

interface Gate extends Pick<Edge, "unread" | "rules" | "log"> {
  /** The path of the file once both checks have let the request by, or the answer that ends it. */
  settle: (req: IncomingMessage) => Promise<string | number>;
}
/** The two checks of one edge: the supplier's own, and ours. */
async function gateOf(env: Settings, folder: string): Promise<Gate> {
  const signed = checker(env);
  const [code, list, log]: [string, List, string[]] = [await packed(), listOf(folder), []];
  const ours = running(code, list, (line) => log.push(line));
  return {
    settle: async (req) => {
      const asked = askedOf(req);
      // CloudFront asks no signature for the methods of a file; the second address is set up without one.
      const open = asked.method === "OPTIONS" || asked.uri === "/edge/state";
      const path = open ? asked.uri : signed(asked, (req.url ?? "").slice(asked.uri.length + 1));
      return path === null ? 403 : ((await ours(asked)) ?? path);
    },
    unread: () => {
      list.broken = true;
      return () => {
        list.broken = false;
      };
    },
    rules: () => sha256(code),
    log,
  };
}

/** What needs no proof: every path of the API but the pages behind the age pass. */
const FREE = /^\/api\/(?!v1\/grown\/)/u;
/** `env` is the same set of EDGE_* values the API and the worker get; the edge listens at EDGE_BASE_URL. */
export async function startEdge(
  env: Settings,
  folder: string,
  { speed, api = "" }: Options = {},
): Promise<Edge> {
  const stats: Stats = { hits: 0, reads: 0, refused: 0, purges: 0 };
  const cache = cacheOf(folder, stats);
  const { settle, ...gate } = await gateOf(env, folder);
  const pages = pagesOf(api);
  const base = env.EDGE_BASE_URL ?? "";

  const { hold, take } = purger(cache.forget);

  const purge = async (req: IncomingMessage, res: ServerResponse) => {
    const asked = await purged(req, new URL(base + (req.url ?? "/")), env);
    if (!asked) return res.writeHead(403).end();
    stats.purges++;
    const answer = take(asked);
    return res.writeHead(answer === "" ? 400 : 201).end(answer);
  };
  const serve = async (req: IncomingMessage, res: ServerResponse) => {
    if (FREE.test(String(req.url))) return pages.open(req, res);
    if (req.method === "POST") return purge(req, res);
    const path = await settle(req);
    if (typeof path === "number") {
      if (path === 403) stats.refused++;
      return res.writeHead(path, { "cache-control": "no-store" }).end();
    }
    if (path.startsWith("/api/")) return pages.page(path, res, env.EDGE_ORIGIN_KEY);
    const { hit, file } = cache.load(path);
    const bytes = await file;
    if (!bytes) return res.writeHead(404).end();
    res.setHeaders(new Headers(hitHeader(hit)));
    return give(req, res, { path, bytes, speed });
  };
  const close = await listen(serve, base);
  return { ...gate, url: base, stats, pages: pages.stats, hold, close };
}

if (import.meta.main) {
  const edge = await startEdge(process.env, process.argv[2] ?? ".", { api: process.argv[3] });
  console.log(`edge at ${edge.url}`);
}
