// TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): edge places that each keep pages of their own, and the second layer behind
// them that joins their misses. A layer keeps what the answer's own Cache-Control allows, counted from the moment the origin was
// asked, and hands out an old copy while one new read runs or while the origin fails. Its readers are calls, not sockets, so one
// process plays a whole crowd; every read of the origin is a real request.
export interface Said {
  readonly status: number;
  readonly control: string;
  readonly body: string;
}
export interface Kept extends Said {
  /** When the origin was asked for it. */
  readonly made: number;
  /** Until when it is fresh, may stand in for a new read, and may stand in for an origin that fails. */
  readonly ends: { readonly fresh: number; readonly late: number; readonly failing: number };
}
export type Origin = (path: string) => Promise<Said>;
type Read = (path: string) => Promise<Kept>;

/** The API behind the edge, one process or several in turn. */
export function originAt(...urls: string[]): Origin {
  let turn = 0;
  return async (path) => {
    const answer = await fetch(`${String(urls[turn++ % urls.length])}${path}`);
    const { status, headers } = answer;
    return { status, control: headers.get("cache-control") ?? "", body: await answer.text() };
  };
}

function keep(said: Said, made: number): Kept {
  const seconds = (part: string) =>
    Number(new RegExp(`\\b${part}=(\\d+)`, "u").exec(said.control)?.[1] ?? 0);
  const fresh = made + seconds("s-maxage") * 1000;
  const late = fresh + seconds("stale-while-revalidate") * 1000;
  return {
    ...said,
    made,
    ends: { fresh, late, failing: fresh + seconds("stale-if-error") * 1000 },
  };
}

/** One memory. Identical misses share one read of what lies behind it. */
function layer(behind: Read): { read: Read; forget: () => void } {
  const kept = new Map<string, Kept>();
  const asked = new Map<string, Promise<Kept>>();
  const ask: Read = (path) => {
    const running = asked.get(path);
    if (running) return running;
    const answer = behind(path)
      .then((got) => {
        if (got.status < 500) kept.set(path, got);
        return got;
      })
      .finally(() => asked.delete(path));
    asked.set(path, answer);
    return answer;
  };
  const read: Read = async (path) => {
    const held = kept.get(path);
    if (!held) return ask(path);
    const now = Date.now();
    if (now < held.ends.fresh) return held;
    const next = ask(path);
    if (now < held.ends.late) {
      next.catch(() => held); // the next reader asks again
      return held;
    }
    const got = await next;
    return got.status >= 500 && now < held.ends.failing ? held : got;
  };
  return {
    read,
    forget: () => {
      kept.clear();
    },
  };
}

export class Edge {
  /** How often the origin was asked. */
  reads = 0;
  private readonly layers: readonly ReturnType<typeof layer>[];
  private readonly places: readonly Read[];

  constructor(origin: Origin, shape: { places: number; shield: boolean }) {
    const source: Read = async (path) => {
      this.reads += 1;
      const made = Date.now();
      return keep(await origin(path), made);
    };
    const shield = layer(source);
    const behind = shape.shield ? shield.read : source;
    const places = Array.from({ length: shape.places }, () => layer(behind));
    this.layers = [shield, ...places];
    this.places = places.map(({ read }) => read);
  }

  get(place: number, path: string): Promise<Kept> {
    const read = this.places[place % this.places.length];
    if (!read) throw new Error("an edge without a place");
    return read(path);
  }

  /** Every place and the second layer lose all they hold. */
  forget(): void {
    for (const { forget } of this.layers) forget();
  }
}
