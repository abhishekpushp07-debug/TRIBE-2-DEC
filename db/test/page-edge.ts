// The edge between readers and the API, as its suppliers keep public pages: by Cache-Control alone, one call to the API for all
// who wait for the same page, and the old page while a new one is on its way. Its clock can be moved.
interface Page {
  status: number;
  text: string;
  /** Until when it is served as it is, and until when it is served while a new one is asked for. */
  fresh: number;
  old: number;
}
const seconds = (header: string, name: string): number =>
  Number(new RegExp(`${name}=(\\d+)`, "u").exec(header)?.[1] ?? 0);

export class PageEdge {
  /** Calls to the API. */
  calls = 0;
  readonly #origin: string;
  readonly #now: () => number;
  readonly #kept = new Map<string, Page>();
  readonly #asked = new Map<string, Promise<Page>>();

  constructor(origin: string, now: () => number) {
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
    const answer = await fetch(`${this.#origin}${path}`);
    const text = await answer.text();
    const life = answer.headers.get("cache-control") ?? "";
    const fresh = this.#now() + seconds(life, "s-maxage") * 1000;
    const old = fresh + seconds(life, "stale-while-revalidate") * 1000;
    const page = { status: answer.status, text, fresh, old };
    this.#kept.set(path, page);
    return page;
  }
}
