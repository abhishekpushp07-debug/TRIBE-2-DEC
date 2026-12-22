// The drama API as its callers see it: one request at a time, and a creator with dramas made through the real endpoints.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { type Account, Stage } from "./drama.ts";

type Nullable<T> = T | null;
interface Words {
  en: string;
  hi: string;
}
/** Every member a drama answer may have; a test reads the ones its route returns. */
export interface Body {
  id: string;
  code: string;
  issues: { path: string; code: string; row?: number }[];
  handle: string;
  name: string;
  title: string;
  state: string;
  revision: number;
  number: number;
  planned_episodes: Nullable<number>;
  listed: boolean;
  next_drama_id: Nullable<string>;
  synopsis: string;
  rating: Nullable<string>;
  descriptors: string[];
  free_episodes: number;
  drama_count: number;
  waiting: Nullable<string>;
  share: string;
  free: boolean;
  poster: Nullable<string>;
  play: Nullable<object>;
  age_step: boolean;
  reason: string;
  released: number;
  total: number;
  /** The numbers that went out and are away now. */
  away: { number: number; words: Words }[];
  wall: { free: number; of: number; words: Words };
  order: {
    free: number;
    released: [number, number][];
    seasons: [number, number][];
    next_at: Nullable<string>;
  };
  channel: { id: string; handle: string; name: string };
  cover: Nullable<object>;
  trailer: Nullable<object>;
  episode: Nullable<object>;
  release_at: Nullable<string>;
  published_at: Nullable<string>;
  next: Nullable<string>;
  dramas: Body[];
  episodes: Body[];
  ranges: { from: number; to: number; access: string }[];
  language: Nullable<string>;
  season: number;
  /** Of a set: where each file went, and what the creator is asked about some of them. */
  files: { name: string; number: Nullable<number>; episode_id: Nullable<string> }[];
  questions: { file: number; number: Nullable<number>; doubt: string; choices: string[] }[];
  /** Of a bulk save: the way back, and the rows that stopped it or stayed. */
  undo: Nullable<{ id: string; until: string }>;
  rows: { row: number; number: Nullable<number>; id: string; revision: number; title: string }[];
  returned: number;
  changed: { id: string; number: Nullable<number>; title: string }[];
  form: Nullable<object>;
  drama: Body;
  /** VD-223: words that wait for their check. */
  held_texts: { field: string; reason: string; text: string }[];
  /** What a refused save hands back. */
  current: Body;
}
export interface Answer {
  status: number;
  headers: Headers;
  text: string;
  body: Body;
}
export interface Call {
  as?: Account | undefined;
  key?: string;
  match?: number;
  ifNone?: string;
  origin?: string | undefined;
  /** The number of this request, so that two answers can be the same in every byte. */
  trace?: string;
  body?: object;
}
export type Caller = (route: string, call?: Call) => Promise<Answer>;

const isBody = (value: unknown): value is Body => typeof value === "object" && value !== null;

function headersOf({ as, key: once, match, ifNone, origin, trace, body }: Call): Headers {
  const headers = new Headers();
  if (as) headers.set("authorization", `Bearer ${as.token}`);
  if (once !== undefined) headers.set("idempotency-key", once);
  if (match !== undefined) headers.set("if-match", `"${match}"`);
  if (ifNone !== undefined) headers.set("if-none-match", ifNone);
  if (origin !== undefined) headers.set("origin", origin);
  if (trace !== undefined) headers.set("x-correlation-id", trace);
  if (body) headers.set("content-type", "application/json");
  return headers;
}

/** `caller(url)("POST /api/v1/…", { as, key, match, body })`: one request, its answer read to the end. */
export function caller(base: string): Caller {
  return async (route, call = {}) => {
    const [method = "GET", path = ""] = route.split(" ");
    const body = call.body ? JSON.stringify(call.body) : null;
    const response = await fetch(base + path, { method, headers: headersOf(call), body });
    const text = await response.text();
    const parsed: unknown = JSON.parse(text || "{}");
    if (!isBody(parsed)) throw new Error("not a JSON object");
    return { status: response.status, headers: response.headers, text, body: parsed };
  };
}

/** A fresh Idempotency-Key. */
export const key = (): string => `k-${randomUUID()}`;

/** A database, the API on it and a caller. `start` is the harness of apps/api. */
export async function openApi(
  tag: string,
  start: (env: Record<string, string>) => Promise<{ url: string; stop: () => Promise<void> }>,
): Promise<{ s: Stage; call: Caller; close: () => Promise<void> }> {
  const s = await Stage.open(tag);
  const limits = { RATE_LIMIT_IP_PER_MIN: "1000000", RATE_LIMIT_PER_MIN: "100000" };
  const api = await start({ DATABASE_URL: s.url, ...limits });
  const close = async () => {
    await api.stop();
    await s.close();
  };
  return { s, call: caller(api.url), close };
}

/** No run of ten digits: a handle with a phone number in it is refused (VD-223). */
export const freshHandle = (): string => `c${randomUUID().slice(0, 18).replaceAll("-", "x")}`;

/** An account with a channel. */
export async function creator(
  s: Stage,
  call: Caller,
): Promise<{ account: Account; handle: string; channel: Body }> {
  const [account, handle] = [await s.account(), freshHandle()];
  const body = { handle, name: "Rang Manch", bio: "Short plays" };
  const made = await call("POST /api/v1/me/channel", { as: account, key: key(), body });
  assert.equal(made.status, 201, made.text);
  return { account, handle, channel: made.body };
}

/** A draft with every detail set and `count` episode slots. */
export async function draft(call: Caller, as: Account, count = 0): Promise<Body> {
  const details = { genres: ["family"], rating: "U", ai_made: false };
  const body = { title: "Rang", language: "hi", ...details };
  const made = await call("POST /api/v1/dramas", { as, key: key(), body });
  assert.equal(made.status, 201, made.text);
  if (count > 0) await slots(call, as, [made.body.id, count]);
  return made.body;
}

/** Adds `count` untitled slots, 100 to a call. */
export async function slots(
  call: Caller,
  as: Account,
  [id, count]: [string, number],
): Promise<void> {
  for (let left = count; left > 0; left -= 100) {
    const episodes = Array.from({ length: Math.min(left, 100) }, () => ({}));
    const route = `POST /api/v1/dramas/${id}/episodes`;
    const made = await call(route, { as, key: key(), body: { episodes } });
    assert.equal(made.status, 201, made.text);
  }
}

/** A new drama with `count` slots, as its creator handles it. */
export async function slotted(
  s: Stage,
  call: Caller,
  count: number,
): Promise<{ as: Account; id: string; base: string; list: () => Promise<Body[]> }> {
  const { account: as } = await creator(s, call);
  const { id } = await draft(call, as, count);
  const base = `/api/v1/dramas/${id}/episodes`;
  const list = async () => (await call(`GET ${base}`, { as })).body.episodes;
  return { as, id, base, list };
}

/** The routes that read and change the drama itself, each with a body it would accept. */
export const detailRoutes = (id: string): Record<string, Call> => ({
  [`GET /api/v1/dramas/${id}`]: {},
  [`PATCH /api/v1/dramas/${id}`]: { match: 1, body: { title: "Mine" } },
  [`DELETE /api/v1/dramas/${id}`]: { match: 1 },
  [`GET /api/v1/dramas/${id}/episodes`]: {},
});

/** A command on one drama that must succeed. */
export type Move = (route: string, body?: object) => Promise<Body>;
export const mover =
  (call: Caller, as: Account, id: string): Move =>
  async (route, body) => {
    const send = { as, key: key(), ...(body && { body }) };
    const moved = await call(`POST /api/v1/dramas/${id}/${route}`, send);
    assert.equal(moved.status, 200, moved.text);
    return moved.body;
  };

/** The id of a draft with `count` slots, each with a finished video. */
export async function prepared(
  s: Stage,
  call: Caller,
  [as, count]: readonly [Account, number],
): Promise<string> {
  const { id } = await draft(call, as, count);
  await s.ready(id);
  return id;
}

/** A released drama with its first `count` episodes out. */
export async function released(
  s: Stage,
  call: Caller,
  [as, count]: readonly [Account, number],
): Promise<{ id: string; move: Move }> {
  const id = await prepared(s, call, [as, count]);
  const move = mover(call, as, id);
  await move("episodes/release", { from: 1, to: count });
  await move("release");
  return { id, move };
}
