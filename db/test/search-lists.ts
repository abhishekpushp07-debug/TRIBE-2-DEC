// The two public lists of words as a phone reads them: suggestions for a start, and the trending words of a language.
import assert from "node:assert/strict";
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
    await new Promise((done) => setTimeout(done, 200));
  }
  return Math.round(performance.now() - start);
}
