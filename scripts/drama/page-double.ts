// TEST-DOUBLE(provider=cloudfront, paid=yes): the edge in front of the public answers. It keeps each by its address for as long
// as its cache-control says (RFC 9111, and RFC 5861 for old copies), joins identical misses and counts both sides. With
// "max-age" in place of "s-maxage" the same rules are those of a phone's own store.
export interface Answer {
  readonly status: number;
  readonly headers: Headers;
  readonly body: Buffer;
}
type Life = "s-maxage" | "max-age";
/** Until when an answer is fresh, may be served while it is asked again, and may be served while the origin fails. */
interface Kept {
  readonly answer: Answer;
  readonly fresh: number;
  readonly refill: number;
  readonly error: number;
}

/** What a phone gets when nothing behind the edge answers. */
const NOBODY: Answer = { status: 504, headers: new Headers(), body: Buffer.alloc(0) };

/** Null for an answer that may not be kept. */
function kept(answer: Answer, life: Life): Kept | null {
  const rule = answer.headers.get("cache-control") ?? "";
  const seconds = (name: string) =>
    1000 * Number(new RegExp(`(?:^|[ ,])${name}=(\\d+)`, "u").exec(rule)?.[1] ?? 0);
  if (answer.status >= 500 || /no-store|private/u.test(rule) || seconds(life) === 0) return null;
  const fresh = Date.now() + seconds(life);
  const refill = fresh + seconds("stale-while-revalidate");
  return { answer, fresh, refill, error: fresh + seconds("stale-if-error") };
}

export class PageEdge {
  /** Reads that came in, and those that went on to the origin. */
  readonly stats = { asked: 0, origin: 0 };
  readonly copies = new Map<string, Kept>();
  private readonly asking = new Map<string, Promise<Answer>>();
  private readonly origin: (path: string) => Promise<Answer>;
  private readonly life: Life;

  constructor(origin: (path: string) => Promise<Answer>, life: Life = "s-maxage") {
    this.origin = origin;
    this.life = life;
  }

  async get(path: string): Promise<Answer> {
    this.stats.asked += 1;
    const copy = this.copies.get(path);
    if (copy && Date.now() < copy.fresh) return copy.answer;
    const next = this.asking.get(path) ?? this.ask(path);
    return copy && Date.now() < copy.refill ? copy.answer : next;
  }

  /** One call for everybody who waits. It never rejects. */
  private ask(path: string): Promise<Answer> {
    const next = this.refill(path).finally(() => this.asking.delete(path));
    this.asking.set(path, next);
    return next;
  }

  private async refill(path: string): Promise<Answer> {
    this.stats.origin += 1;
    const answer = await this.origin(path).catch(() => NOBODY);
    const old = this.copies.get(path);
    if (answer.status >= 500 && old && Date.now() < old.error) return old.answer;
    const copy = kept(answer, this.life);
    if (copy) this.copies.set(path, copy);
    else this.copies.delete(path);
    return answer;
  }
}
