// TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): the part of the edge that keeps public answers. Each place keeps an answer for
// as long as the answer itself says, serves the old one while it asks for a new one, and asks once for all who wait.
interface Kept {
  readonly text: string;
  readonly at: number;
  /** Seconds a phone, this place, and this place while it asks may go on using it. */
  readonly own: number;
  readonly shared: number;
  readonly refill: number;
}
const now = () => performance.now() / 1000;
const seconds = (rule: string, name: string) =>
  Number(new RegExp(`(?:^|\\W)${name}=(\\d+)`, "u").exec(rule)?.[1] ?? 0);

export class PageEdge {
  /** When the origin was asked, in seconds of performance.now(). */
  readonly asked: number[] = [];
  readonly #origin: string;
  readonly #kept = new Map<string, Kept>();
  readonly #asking = new Map<string, Promise<Kept>>();
  constructor(origin: string) {
    this.#origin = origin;
  }

  async get(path: string): Promise<Kept> {
    const kept = this.#kept.get(path);
    const age = now() - (kept?.at ?? -Infinity);
    if (kept && age < kept.shared) return kept;
    const fresh = this.#asking.get(path) ?? this.#ask(path);
    return kept && age < kept.shared + kept.refill ? kept : fresh;
  }

  #ask(path: string): Promise<Kept> {
    const asking = this.#fetch(path);
    this.#asking.set(path, asking);
    return asking;
  }
  async #fetch(path: string): Promise<Kept> {
    this.asked.push(now());
    const answer = await fetch(this.#origin + path);
    const rule = answer.headers.get("cache-control") ?? "";
    const kept = {
      text: await answer.text(),
      at: now(),
      own: seconds(rule, "max-age"),
      shared: seconds(rule, "s-maxage"),
      refill: seconds(rule, "stale-while-revalidate"),
    };
    this.#kept.set(path, kept);
    this.#asking.delete(path);
    return kept;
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
    if (this.#held && this.#held.until > now()) return this.#held.text;
    const { text, own } = await this.#place.get(this.#path);
    this.#held = { text, until: now() + own };
    return text;
  }
}
