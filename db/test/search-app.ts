// The search as its callers see it: the API on a catalogue of its own, with the line to its database counted.
import assert from "node:assert/strict";
import { type Answer, type Call, type Caller, openApi } from "./drama-api.ts";
import type { Stage } from "./drama.ts";
import { type Wire, wire } from "./wire.ts";

type Nullable<T> = T | null;
export interface Card {
  id: string;
  title: string;
  title_other: Nullable<{ name: string; language: string }>;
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
  empty: {
    maybe: string | null;
    without: { filter: string; dramas: number } | null;
    instead: Card[];
  } | null;
  code: string;
  issues: { path: string; code: string }[];
}
export type Page = Omit<Answer, "body"> & { body: Found };
type Start = (env: Record<string, string>) => Promise<{ url: string; stop: () => Promise<void> }>;
type Query = Record<string, string | number>;

const isFound = (value: unknown): value is Found => typeof value === "object" && value !== null;

export interface SearchApp {
  s: Stage;
  call: Caller;
  line: Wire;
  /** One search, whatever its answer. */
  ask: (query: string | Query, more?: Call) => Promise<Page>;
  /** The ids of its dramas, in order. */
  ids: (query: string | Query) => Promise<string[]>;
  /** The first of these titles for each typed text, by their places: how many stand among the first `top`. */
  near: (typed: readonly string[], wanted: readonly string[], top: number) => Promise<string[]>;
  close: () => Promise<void>;
}

export async function openSearch(tag: string, start: Start): Promise<SearchApp> {
  const lines: Wire[] = [];
  const app = await openApi(tag, async (env) => {
    const made = await wire(env.DATABASE_URL ?? "");
    lines.push(made);
    return start({ ...env, DATABASE_URL: made.url });
  });
  const [line] = lines;
  assert.ok(line);
  const ask = async (query: string | Query, more?: Call): Promise<Page> => {
    const sent = typeof query === "string" ? { q: query } : query;
    const members = Object.entries(sent).map(([name, value]) => [name, String(value)]);
    const search = new URLSearchParams(members).toString();
    const answer = await app.call(`GET /api/v1/public/search?${search}`, more);
    const body: unknown = JSON.parse(answer.text);
    if (!isFound(body)) throw new Error("not an answer");
    return { ...answer, body };
  };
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
  return { s: app.s, call: app.call, line, ask, ids, near, close };
}
