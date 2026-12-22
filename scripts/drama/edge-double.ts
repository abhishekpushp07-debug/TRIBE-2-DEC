// TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): a small local video edge. It checks signatures the way both suppliers
// document it, runs our own check (apps/edge/check.ts) as the supplier would, serves a folder, joins identical misses and
// takes purges. A path stays as it was sent until the store is asked, and the store follows every dot in it.
//   node scripts/drama/edge-double.ts <folder>     with the EDGE_* settings of the API and the worker in the environment
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { join, normalize } from "node:path";
import { give, readOrNull } from "./edge-answer.ts";
import { type FunctionDouble, functionDouble } from "./edge-function-double.ts";
import { type HeldLines, listDouble } from "./edge-list-double.ts";
import { askedOf } from "./edge-rules.ts";
import { checker, matches } from "./edge-signatures.ts";
import { purger, type Settings } from "./purge-double.ts";

interface Stats {
  hits: number;
  reads: number;
  refused: number;
  purges: number;
}
export interface Edge {
  url: string;
  stats: Stats;
  /** From now on a purge is taken but not finished, as at CloudFront; what comes back finishes them all. */
  hold: () => () => void;
  /** The supplier's own block list. */
  list: HeldLines;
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

type Door = (req: IncomingMessage, res: ServerResponse) => Promise<unknown>;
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

/** The path of the file once both checks have let the request by, or the answer that ends it. */
type Gate = (req: IncomingMessage) => Promise<string | number>;
/** The two checks of one edge: the supplier's own, and ours. */
function gateOf(env: Settings, { ours }: FunctionDouble): Gate {
  const signed = checker(env);
  return async (req) => {
    const asked = askedOf(req);
    // CloudFront asks no signature for the methods of a file; the second address is set up without one.
    const open = asked.method === "OPTIONS" || asked.uri === "/edge/state";
    const path = open ? asked.uri : signed(asked, (req.url ?? "").slice(asked.uri.length + 1));
    return path === null ? 403 : ((await ours(asked)) ?? path);
  };
}

/** `env` is the same set of EDGE_* values the API and the worker get; the edge listens at EDGE_BASE_URL. */
export async function startEdge(
  env: Settings,
  folder: string,
  { speed }: Options = {},
): Promise<Edge> {
  const stats: Stats = { hits: 0, reads: 0, refused: 0, purges: 0 };
  const cache = cacheOf(folder, stats);
  const lines = listDouble(env, folder);
  const check = await functionDouble(env, lines);
  const settle = gateOf(env, check);
  const purge = purger(env, stats, cache.forget);
  /** The supplier's API stands at the same address here. */
  const doors: [path: string, door: Door][] = [
    ["/key-value-stores/", lines.serve],
    ["/2020-05-31/function/", check.serve],
    ["/2020-05-31/distribution/", purge.serve],
    ["/purge?", purge.serve],
  ];
  const serve: Door = async (req, res) => {
    const api = doors.find(([path]) => req.url?.startsWith(path) === true)?.[1];
    if (api) return api(req, res);
    const path = await settle(req);
    if (typeof path === "number") {
      if (path === 403) stats.refused++;
      return res.writeHead(path, { "cache-control": "no-store" }).end();
    }
    const bytes = await cache.load(path);
    return bytes ? give(req, res, { path, bytes, speed }) : res.writeHead(404).end();
  };
  const server = createServer((req, res) => {
    serve(req, res).catch((error: unknown) => {
      console.error("a fault of the edge double:", error);
      res.writeHead(500).end();
    });
  });
  const url = env.EDGE_BASE_URL ?? "";
  const close = await listen(server, url);
  const { held: list, unread } = lines;
  return { url, stats, list, hold: purge.hold, unread, rules: check.rules, log: check.log, close };
}

if (import.meta.main) {
  const edge = await startEdge(process.env, process.argv[2] ?? ".");
  console.log(`edge at ${edge.url}`);
}
