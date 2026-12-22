// TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): the edge before the public answers and the covers (VD-119, VD-120). Each of
// its places keeps an answer as its cache-control says: fresh for s-maxage, then served on while one call brings the new one.
// Equal misses share a call. The clock of all places can be moved.
import { once } from "node:events";
import { createServer } from "node:http";
import { buffer } from "node:stream/consumers";

export interface Answer {
  readonly status: number;
  readonly headers: Headers;
  readonly body: Buffer;
}
interface Spot {
  answer?: Answer;
  call?: Promise<Answer> | undefined;
  fresh: number;
  old: number;
}

/** Of what stands behind the "?" only this makes another answer; the supplier's cache key is set so. */
const IN_KEY = "after";
const PICTURE = new Headers({ "cache-control": "public, max-age=31536000, immutable" });

function life({ headers }: Answer, name: string): number {
  const rules = (headers.get("cache-control") ?? "").split(", ");
  const rule = rules.find((one) => one.startsWith(`${name}=`));
  return Number(rule?.slice(name.length + 1) ?? 0) * 1000;
}

export class PageEdge {
  /** Every call to the API and to the store, by its address. */
  readonly calls: string[] = [];
  /** The object store: the covers by their address. */
  readonly store = new Map<string, Buffer>();
  private readonly spots = new Map<string, Spot>();
  private readonly api: string;
  private ahead = 0;

  constructor(api: string) {
    this.api = api;
  }

  /** Moves the clock of every place. */
  later(ms: number): void {
    this.ahead += ms;
  }

  /** What a reader near this place gets for an address; its host does not count. */
  open(address: string, place = 0): Promise<Answer> {
    const path = this.keyOf(address);
    const spot = this.spots.get(`${place} ${path}`) ?? { fresh: 0, old: 0 };
    this.spots.set(`${place} ${path}`, spot);
    const { answer } = spot;
    if (answer && this.now() < spot.fresh) return Promise.resolve(answer);
    spot.call ??= this.refill(spot, path);
    return answer && this.now() < spot.old ? Promise.resolve(answer) : spot.call;
  }

  private keyOf(address: string): string {
    const { pathname, searchParams } = new URL(address, this.api);
    const value = searchParams.get(IN_KEY);
    return value === null ? pathname : `${pathname}?${IN_KEY}=${encodeURIComponent(value)}`;
  }

  private now(): number {
    return Date.now() + this.ahead;
  }

  private async refill(spot: Spot, path: string): Promise<Answer> {
    this.calls.push(path);
    try {
      const answer = await this.ask(path);
      spot.fresh = this.now() + Math.max(life(answer, "max-age"), life(answer, "s-maxage"));
      spot.old = spot.fresh + life(answer, "stale-while-revalidate");
      spot.answer = answer;
      return answer;
    } finally {
      spot.call = undefined;
    }
  }

  private async ask(path: string): Promise<Answer> {
    const picture = this.store.get(path);
    if (picture) return { status: 200, headers: PICTURE, body: picture };
    const { status, headers, body } = await fetch(this.api + path);
    return { status, headers, body: await buffer(body ?? []) };
  }
}

/** The same edge for readers that come over HTTP; what comes back closes it. */
export async function listen(edge: PageEdge, port: number): Promise<() => void> {
  const server = createServer((req, res) => {
    void edge.open(req.url ?? "/").then(({ status, headers, body }) => {
      res.writeHead(status, Object.fromEntries(headers)).end(body);
    });
  }).listen(port, "127.0.0.1");
  await once(server, "listening");
  return () => {
    server.closeAllConnections();
    server.close();
  };
}
