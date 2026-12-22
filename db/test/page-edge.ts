// TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): the edge between readers and the API, as its suppliers keep public pages: by
// Cache-Control alone, one call to the API for all who wait for the same page, and the old page while a new one is on its way. Its
// clock can be moved.
interface Page {
  status: number;
  text: string;
  /** Seconds a phone may go on using its own copy. */
  own: number;
  /** Until when it is served as it is, and until when it is served while a new one is asked for. */
  fresh: number;
  old: number;
}
const seconds = (header: string, name: string): number =>
  Number(new RegExp(`(?:^|\\W)${name}=(\\d+)`, "u").exec(header)?.[1] ?? 0);

export class PageEdge {
  /** Calls to the API. */
  calls = 0;
  /** When each of them was made, in seconds of performance.now(). */
  readonly asked: number[] = [];
  readonly #origin: string;
  readonly #now: () => number;
  readonly #kept = new Map<string, Page>();
  readonly #asked = new Map<string, Promise<Page>>();

  constructor(origin: string, now: () => number = () => performance.now()) {
    this.#origin = origin;
    this.#now = now;
  }

  get(path: string): Promise<Page> {
    const kept = this.#kept.get(path);
    const now = this.#now();
    if (kept && now < kept.fresh) return Promise.resolve(kept);
    const asked = this.#ask(path);
    return kept && now < kept.old ? Promise.resolve(kept) : asked;
  }

  /** Every page that is on its way has arrived. */
  async settled(): Promise<void> {
    await Promise.all(this.#asked.values());
  }

  #ask(path: string): Promise<Page> {
    const running = this.#asked.get(path);
    if (running) return running;
    const asked = this.#fetch(path).finally(() => this.#asked.delete(path));
    this.#asked.set(path, asked);
    return asked;
  }

  async #fetch(path: string): Promise<Page> {
    this.calls += 1;
    this.asked.push(performance.now() / 1000);
    const answer = await fetch(`${this.#origin}${path}`);
    const text = await answer.text();
    const life = answer.headers.get("cache-control") ?? "";
    const fresh = this.#now() + seconds(life, "s-maxage") * 1000;
    const old = fresh + seconds(life, "stale-while-revalidate") * 1000;
    const page = { status: answer.status, text, own: seconds(life, "max-age"), fresh, old };
    this.#kept.set(path, page);
    return page;
  }
}

/** A phone that shows one page and asks again when its own copy has run out. */
export class Reader {
  readonly #place: PageEdge;
  readonly #path: string;
  #held: { text: string; until: number } | undefined;
  constructor(place: PageEdge, path: string) {
    this.#place = place;
    this.#path = path;
  }
  async page(): Promise<string> {
    if (this.#held && this.#held.until > performance.now()) return this.#held.text;
    const { text, own } = await this.#place.get(this.#path);
    this.#held = { text, until: performance.now() + own * 1000 };
    return text;
  }
}
