// The two public lists of words as a phone reads them: suggestions for a start, and the trending words of a language; from the
// API, or from an edge in front of it.
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import type { SearchApp } from "./search-app.ts";

type Nullable<T> = T | null;
export interface Line {
  kind: "drama" | "channel" | "word";
  text: string;
  id: Nullable<string>;
}
export interface Trending {
  made_at: Nullable<string>;
  words: { text: string; rising: boolean; cover: Nullable<object> }[];
}
const isSuggested = (value: unknown): value is { suggestions: Line[] } =>
  typeof value === "object" && value !== null && "suggestions" in value;
const isTrending = (value: unknown): value is Trending =>
  typeof value === "object" && value !== null && "words" in value;

async function get<T>(
  app: SearchApp,
  path: string,
  is: (value: unknown) => value is T,
): Promise<T> {
  const response = await fetch(`${app.url}/api/v1/public/${path}`);
  const body: unknown = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  if (!is(body)) throw new Error("not the answer of this address");
  return body;
}
export async function suggested(app: SearchApp, q: string, language = "hi"): Promise<Line[]> {
  const query = new URLSearchParams({ q, language }).toString();
  return (await get(app, `suggest?${query}`, isSuggested)).suggestions;
}
export const trending = (app: SearchApp, language = "hi"): Promise<Trending> =>
  get(app, `trending-words?language=${language}`, isTrending);
export const trendingWords = async (app: SearchApp, language = "hi"): Promise<string[]> =>
  (await trending(app, language)).words.map(({ text }) => text);
/** Asks until the test holds; answers after how many ms, or fails after `limit`. */
export async function until(limit: number, holds: () => Promise<boolean>): Promise<number> {
  const start = performance.now();
  while (!(await holds())) {
    assert.ok(performance.now() - start < limit, `not within ${limit} ms`);
    await sleep(200);
  }
  return Math.round(performance.now() - start);
}

interface Kept {
  readonly text: string;
  /** The second it was fetched. */
  readonly at: number;
  /** Seconds in which it may be shown, those among them in which a new one is on its way. */
  readonly lives: number;
}
const secondsOf = (header: string, name: string): number =>
  Number(new RegExp(`(?:^|[ ,])${name}=(\\d+)`, "u").exec(header)?.[1] ?? 0);
/**
 * TEST-DOUBLE(provider=cloudfront+bunny, paid=yes): the edge in front of the public answers. It keeps an answer as long as the
 * answer's own Cache-Control says, as both suppliers do, by a clock that a test may move on.
 */
export class PageEdge {
  private readonly origin: string;
  private readonly start = performance.now();
  private readonly kept = new Map<string, Kept>();
  private ahead = 0;
  constructor(origin: string) {
    this.origin = origin;
  }

  /** Moves its clock to this second after its start. */
  forward(second: number): void {
    this.ahead += second - this.now();
  }

  /** What a phone behind this edge gets: a kept copy for as long as one may be shown. */
  async read(path: string): Promise<string> {
    const held = this.kept.get(path);
    if (held && this.now() - held.at < held.lives) return held.text;
    const next = await this.fetch(path);
    this.kept.set(path, next);
    return next.text;
  }

  /** Fetches until the API gives a new answer, and keeps the last old one: the copy that ends latest of all. */
  async keepOld(path: string, isOld: (text: string) => boolean): Promise<void> {
    for (;;) {
      const next = await this.fetch(path);
      if (!isOld(next.text)) return;
      this.kept.set(path, next);
      await sleep(100);
    }
  }

  private now(): number {
    return (performance.now() - this.start) / 1000 + this.ahead;
  }
  private async fetch(path: string): Promise<Kept> {
    const at = this.now();
    const response = await fetch(this.origin + path);
    assert.equal(response.status, 200, path);
    const header = response.headers.get("cache-control") ?? "";
    const lives = secondsOf(header, "s-maxage") + secondsOf(header, "stale-while-revalidate");
    return { text: await response.text(), at, lives };
  }
}
