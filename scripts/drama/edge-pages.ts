// TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): the part of the edge in front of the API, for edge-double.ts. It keeps an
// answer as long as the answer's own Cache-Control says, asks once for all who wait for the same one, and goes on with an old one
// while the API is away. Everything that is not a page goes to the API and back.
import type { IncomingMessage, ServerResponse } from "node:http";

export interface Pages {
  /** Pages that came from memory, and those the API was asked for. */
  stats: { hits: number; refills: number };
  /** One page, by its path at the API. The key goes with it where the edge has checked a pass. */
  page: (path: string, res: ServerResponse, key?: string) => Promise<void>;
  /** A page that everybody may read, or any other call. */
  open: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
}
interface Copy {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
  /** Until when it is fresh, may be served while a new one is on its way, and may be served while the API fails. */
  fresh: number;
  old: number;
  spare: number;
}

/** How each supplier says that an answer came from its memory. */
export const hitHeader = (hit: boolean): Record<string, string> => ({
  "x-cache": `${hit ? "Hit" : "Miss"} from cloudfront`,
  "cdn-cache": hit ? "HIT" : "MISS",
});
function send(res: ServerResponse, { status, headers, body }: Copy, hit: boolean): void {
  res.writeHead(status, { ...headers, ...hitHeader(hit) }).end(body);
}
/** The API is away and there is nothing to say instead. */
const away = (res: ServerResponse) => {
  res.writeHead(504, { "cache-control": "no-store" }).end();
};

/** What belongs to one connection and is not passed on. */
const HOP = ["connection", "content-length", "host", "keep-alive", "transfer-encoding"];
const passed = (headers: Iterable<[string, unknown]>) =>
  Object.fromEntries(
    [...headers]
      .filter(([name]) => !HOP.includes(name))
      .map(([name, value]) => [name, String(value)]),
  );
const WAIT_MS = 10_000;
async function ask(api: string, path: string, how: RequestInit = {}): Promise<Copy> {
  const answer = await fetch(api + path, { ...how, signal: AbortSignal.timeout(WAIT_MS) });
  const rule = answer.headers.get("cache-control") ?? "";
  const seconds = (name: string) =>
    Number(new RegExp(`(?:^|[ ,])${name}=(\\d+)`, "u").exec(rule)?.[1] ?? 0);
  const fresh = Date.now() + seconds("s-maxage") * 1000;
  return {
    status: answer.status,
    headers: passed(answer.headers),
    body: Buffer.from(await answer.arrayBuffer()),
    fresh,
    old: fresh + seconds("stale-while-revalidate") * 1000,
    spare: fresh + seconds("stale-if-error") * 1000,
  };
}
async function through(api: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
  let text = "";
  for await (const part of req) text += String(part);
  const how = {
    method: String(req.method),
    headers: passed(Object.entries(req.headers)),
    body: text === "" ? null : text,
  };
  try {
    const { status, headers, body } = await ask(api, String(req.url), how);
    res.writeHead(status, headers).end(body);
  } catch {
    away(res);
  }
}

/** `api` is the address of the API whose pages these are. */
export function pagesOf(api: string): Pages {
  const stats = { hits: 0, refills: 0 };
  const kept = new Map<string, Copy>();
  const running = new Map<string, Promise<Copy>>();
  const refill = async (path: string, key?: string) => {
    stats.refills++;
    const copy = await ask(api, path, key === undefined ? {} : { headers: { "x-edge-key": key } });
    if (copy.status >= 500) throw new Error(`the API answers ${copy.status}`);
    if (copy.fresh > Date.now()) kept.set(path, copy);
    return copy;
  };
  const joined = (path: string, key?: string) => {
    const one = running.get(path) ?? refill(path, key).finally(() => running.delete(path));
    running.set(path, one);
    return one;
  };
  const page: Pages["page"] = async (path, res, key) => {
    const copy = kept.get(path);
    const now = Date.now();
    if (copy && now < copy.old) {
      stats.hits++;
      send(res, copy, true);
      if (now >= copy.fresh) await joined(path, key).catch(() => copy);
      return;
    }
    try {
      send(res, await joined(path, key), false);
    } catch {
      if (copy && now < copy.spare) send(res, copy, true);
      else away(res);
    }
  };
  const isPage = ({ method, url = "" }: IncomingMessage) =>
    method === "GET" && url.startsWith("/api/v1/public/");
  const open: Pages["open"] = (req, res) =>
    isPage(req) ? page(String(req.url), res) : through(api, req, res);
  return { stats, page, open };
}
