// TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): how the edge keeps our pages. It gives /s/<code> and / to the page routes of the
// API, keeps each public answer as long as the answer itself allows, asks once for all who wait, packs text, and passes everything
// that knows who asks straight through. It stands in front of the API alone, or beside the files in edge-double.ts.
import type { IncomingMessage, ServerResponse } from "node:http";
import { promisify } from "node:util";
import { brotliCompress, constants } from "node:zlib";

const pack = promisify(brotliCompress);
const FAST = { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } };
const PUBLIC = "/api/v1/public/";
/** What the edge takes from an answer of the API and sends on. */
const SENT = ["content-type", "cache-control", "etag", "content-security-policy", "retry-after"];
const SENT_BACK = [...SENT, "set-cookie", "x-content-type-options", "referrer-policy", "location"];

interface Kept {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
  packed: Buffer;
  /** Milliseconds: when it was asked for, and how long it is fresh, may be old, and may be old while the API fails. */
  at: number;
  fresh: number;
  old: number;
  spare: number;
}
export interface Pages {
  handle: (req: IncomingMessage, res: ServerResponse) => Promise<void>;
  /** `origin`: calls that reached the API for an answer that the edge may keep. */
  stats: { opens: number; origin: number };
}

/** The page behind an address of the web host. Of a share link only its code counts: the rest is for the page's own script. */
function pageOf(address: string): string {
  const { pathname, searchParams } = new URL(address, "http://edge");
  if (pathname === "/") return `${PUBLIC}web`;
  if (pathname.startsWith("/s/")) return `${PUBLIC}web${pathname}`;
  searchParams.sort();
  const query = searchParams.toString();
  return query === "" ? pathname : `${pathname}?${query}`;
}
const secondsIn = (rule: string, name: string): number =>
  1000 * Number(new RegExp(`(?:^|[ ,])${name}=(\\d+)`, "u").exec(rule)?.[1] ?? 0);
const headersOf = (answer: Response, names: readonly string[]): Record<string, string> =>
  Object.fromEntries(
    names.flatMap((name) => {
      const value = answer.headers.get(name);
      return value === null ? [] : [[name, value]];
    }),
  );

/** The answers that the edge holds, by address. `now` is the edge's clock in milliseconds. */
class Shelf {
  readonly stats = { opens: 0, origin: 0 };
  private readonly api: string;
  private readonly now: () => number;
  private readonly kept = new Map<string, Kept>();
  private readonly asked = new Map<string, Promise<Kept>>();
  constructor(api: string, now: () => number) {
    this.api = api;
    this.now = now;
  }

  async get(page: string): Promise<Kept> {
    this.stats.opens += 1;
    const kept = this.kept.get(page);
    const age = kept ? this.now() - kept.at : 0;
    if (!kept) return this.refill(page);
    if (age < kept.fresh) return kept;
    const refill = this.better(page, age < kept.fresh + kept.spare ? kept : undefined);
    return age < kept.fresh + kept.old ? kept : refill;
  }
  /** What the API says now, or while it fails what we still have. */
  private async better(page: string, spare: Kept | undefined): Promise<Kept> {
    try {
      const fresh = await this.refill(page);
      return fresh.status >= 500 && spare ? spare : fresh;
    } catch (error) {
      if (spare) return spare;
      throw error;
    }
  }
  private refill(page: string): Promise<Kept> {
    const known = this.asked.get(page);
    if (known) return known;
    const asked = this.ask(page).finally(() => this.asked.delete(page));
    this.asked.set(page, asked);
    return asked;
  }
  private async ask(page: string): Promise<Kept> {
    this.stats.origin += 1;
    const at = this.now();
    const answer = await fetch(this.api + page);
    const body = Buffer.from(await answer.arrayBuffer());
    const rule = answer.headers.get("cache-control") ?? "";
    const kept = {
      status: answer.status,
      headers: headersOf(answer, SENT),
      body,
      packed: await pack(body, FAST),
      at,
      fresh: secondsIn(rule, rule.includes("s-maxage") ? "s-maxage" : "max-age"),
      old: secondsIn(rule, "stale-while-revalidate"),
      spare: secondsIn(rule, "stale-if-error"),
    };
    if (answer.status < 500 && kept.fresh > 0) this.kept.set(page, kept);
    return kept;
  }
}

async function bodyOf(req: IncomingMessage): Promise<Buffer | null> {
  const parts: Buffer[] = [];
  for await (const part of req) if (part instanceof Buffer) parts.push(part);
  return parts.length === 0 ? null : Buffer.concat(parts);
}
/** Everything that is not a public answer: to the API and back, untouched. */
async function through(api: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers))
    if (typeof value === "string" && !["host", "connection", "content-length"].includes(name))
      headers.set(name, value);
  const { method = "GET", url = "/" } = req;
  const body = await bodyOf(req);
  const answer = await fetch(api + url, { method, headers, body, redirect: "manual" });
  res.writeHead(answer.status, headersOf(answer, SENT_BACK));
  res.end(Buffer.from(await answer.arrayBuffer()));
}

export function pagesOf(api: string, now: () => number = Date.now): Pages {
  const shelf = new Shelf(api, now);
  return {
    stats: shelf.stats,
    handle: async (req, res) => {
      const page = pageOf(req.url ?? "/");
      if (req.method !== "GET" || !page.startsWith(PUBLIC)) {
        await through(api, req, res);
        return;
      }
      const { status, headers, body, packed } = await shelf.get(page);
      if (headers.etag !== undefined && req.headers["if-none-match"] === headers.etag) {
        res.writeHead(304, headers).end();
        return;
      }
      const small = String(req.headers["accept-encoding"]).includes("br");
      const more = small ? { "content-encoding": "br" } : {};
      res.writeHead(status, { ...headers, ...more }).end(small ? packed : body);
    },
  };
}
