// TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): the edge before the shared lists, for the minute after a change (VD-401,
// VD-402). It keeps an answer for as long as the answer's own Cache-Control says, one for each whole address, and a phone keeps
// it longer. Its clock runs, and a test moves it on, so that a minute passes in seconds.
import assert from "node:assert/strict";

interface Kept {
  readonly text: string;
  readonly at: number;
  /** Seconds a phone keeps it, the edge keeps it, and the edge serves it once more while it asks. */
  readonly phone: number;
  readonly edge: number;
  readonly refill: number;
}
const MINUTE = 60;
/** The API hears of a change within 5 seconds of real time. For that long the clock runs as it does outside. */
const REAL = 6;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export class EdgeMinute {
  private readonly kept = new Map<string, Kept>();
  private readonly url: string;
  private refills: Promise<Kept>[] = [];
  private ahead = 0;

  constructor(url: string) {
    this.url = url;
  }

  /** Moves the clock on by this many seconds. */
  pass(seconds: number): void {
    this.ahead += seconds;
  }

  /** What a phone is given for this path now. */
  async read(path: string): Promise<Kept> {
    const kept = this.kept.get(path);
    const age = kept ? this.now() - kept.at : Infinity;
    if (!kept || age >= kept.edge + kept.refill) return this.fill(path);
    if (age >= kept.edge) this.refills.push(this.fill(path));
    return kept;
  }

  /** Reads all of them, spread over the time the edge keeps one, so that their copies end one after the other. */
  async warm(paths: readonly string[]): Promise<void> {
    for (const path of paths) {
      const { edge } = await this.fill(path);
      this.pass(edge / paths.length);
    }
  }

  /**
   * Reads all of them once a second for the minute after a change. `last` is the last second in which a phone may have shown an
   * old one: a phone goes on with what it got for as long as the header allows. `texts` is what the last second gave.
   */
  async minuteAfter(
    paths: readonly string[],
    old: (text: string) => boolean,
  ): Promise<{ last: number; reads: number; texts: string[] }> {
    let last = 0;
    let texts: string[] = [];
    for (let second = 0; second <= MINUTE; second += 1) {
      const answers = await Promise.all(paths.map((path) => this.read(path)));
      await Promise.all(this.refills);
      this.refills = [];
      texts = answers.map(({ text }) => text);
      for (const { text, phone } of answers) if (old(text)) last = second + phone;
      if (second < REAL) await wait(1000);
      else this.pass(1);
    }
    return { last, reads: paths.length * (MINUTE + 1), texts };
  }

  private now(): number {
    return Date.now() / 1000 + this.ahead;
  }

  private async fill(path: string): Promise<Kept> {
    const answer = await fetch(this.url + path);
    const text = await answer.text();
    assert.equal(answer.status, 200, `${path} ${text}`);
    const header = answer.headers.get("cache-control") ?? "";
    const of = (name: string) =>
      Number(new RegExp(`(?:^|\\W)${name}=(\\d+)`, "u").exec(header)?.[1]);
    const [phone, edge, refill] = [of("max-age"), of("s-maxage"), of("stale-while-revalidate")];
    const kept = { text, at: this.now(), phone, edge, refill };
    this.kept.set(path, kept);
    return kept;
  }
}
