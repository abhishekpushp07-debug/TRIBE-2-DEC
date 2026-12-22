// The search as its callers see it: the API on a catalogue of its own, with the line to its database counted.
import assert from "node:assert/strict";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { type Answer, type Caller, openApi } from "./drama-api.ts";
import type { Account, Stage } from "./drama.ts";
import { type Wire, wire } from "./wire.ts";

type Nullable<T> = T | null;
/** Where typed words stand in a title. */
type Places = { from: number; to: number }[];
export interface Card {
  id: string;
  title: string;
  title_other: Nullable<{ name: string; language: string }>;
  typed: Nullable<{ whole: boolean; title: Places; other: Places }>;
  language: string;
  genres: string[];
  rating: string;
  episodes: number;
  length_ms: number;
  completed: boolean;
  published_at: string;
  channel: { id: string; handle: string; name: string };
}
export interface Channel {
  id: string;
  whole: boolean;
  handle: string;
  name: string;
  followers: number;
  drama_count: number;
  dramas: Card[];
}
/** Every member a search answer may have. */
export interface Found {
  q: string;
  said: string | null;
  episode: { number: number; state: string; id: string | null } | null;
  channels: Channel[];
  dramas: Card[];
  next: string | null;
  age_step: string | null;
  empty: {
    maybe: string | null;
    without: { filter: string; dramas: number } | null;
    instead: { language: string; genre: string | null; dramas: Card[] };
  } | null;
  code: string;
  issues: { path: string; code: string }[];
}
export type Page = Omit<Answer, "body"> & { body: Found };
type Query = Record<string, string | number>;
interface From {
  as?: Account | undefined;
  /** The caller's address. Without one every search comes from another. */
  address?: string;
}

const isFound = (value: unknown): value is Found => typeof value === "object" && value !== null;

export interface SearchApp {
  s: Stage;
  call: Caller;
  line: Wire;
  url: string;
  /** Every line the API has logged. */
  logs: () => readonly string[];
  /** One search, whatever its answer. */
  ask: (query: string | Query, from?: From) => Promise<Page>;
  /** The ids of its dramas, in order. */
  ids: (query: string | Query) => Promise<string[]>;
  /** The first of these titles for each typed text, by their places: how many stand among the first `top`. */
  near: (typed: readonly string[], wanted: readonly string[], top: number) => Promise<string[]>;
  close: () => Promise<void>;
}

/** `asker(url)(query, from)`: one search, its answer read to the end. */
export function asker(url: () => string): SearchApp["ask"] {
  let count = 0;
  return async (query, { as, address } = {}) => {
    const sent = typeof query === "string" ? { q: query } : query;
    const members = Object.entries(sent).map(([name, value]): [string, string] => [
      name,
      String(value),
    ]);
    count += 1;
    const headers = new Headers({
      "x-forwarded-for": address ?? `10.${count >> 16}.${(count >> 8) & 255}.${count & 255}`,
    });
    if (as) headers.set("authorization", `Bearer ${as.token}`);
    const path = `/api/v1/public/search?${new URLSearchParams(members).toString()}`;
    const response = await fetch(url() + path, { headers });
    const text = await response.text();
    const body: unknown = JSON.parse(text);
    if (!isFound(body)) throw new Error("not an answer");
    return { status: response.status, headers: response.headers, text, body };
  };
}

export async function openSearch(
  tag: string,
  make?: Parameters<typeof openApi>[2],
): Promise<SearchApp> {
  const lines: Wire[] = [];
  let url = "";
  let logs: readonly string[] = [];
  const start = async (env: Record<string, string>) => {
    const made = await wire(env.DATABASE_URL ?? "", "");
    lines.push(made);
    const api = await startApi({ ...env, DATABASE_URL: made.url, TRUST_PROXY_HOPS: "1" });
    ({ url, logs } = api);
    return api;
  };
  const app = await openApi(tag, start, make);
  const [line] = lines;
  assert.ok(line);
  const ask = asker(() => url);
  const ids = async (query: string | Query) => {
    const { status, text, body } = await ask(query);
    assert.equal(status, 200, text);
    return body.dramas.map((card) => card.id);
  };
  const near = async (typed: readonly string[], wanted: readonly string[], top: number) => {
    const missed: string[] = [];
    for (const [i, text] of typed.entries())
      if (!(await ids(text)).slice(0, top).includes(wanted[i] ?? "")) missed.push(text);
    return missed;
  };
  const close = async () => {
    await app.close();
    line.close();
  };
  return { s: app.s, call: app.call, line, url, logs: () => logs, ask, ids, near, close };
}
