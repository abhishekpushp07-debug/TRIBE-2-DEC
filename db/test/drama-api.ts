// The drama API as its callers see it: one request at a time, and a creator with dramas made through the real endpoints.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { type Account, Stage } from "./drama.ts";

/** Every member a drama answer may have; a test reads the ones its route returns. */
export interface Body {
  id: string;
  code: string;
  issues: { path: string; code: string }[];
  handle: string;
  name: string;
  title: string;
  state: string;
  revision: number;
  number: number;
  waiting: string | null;
  release_at: string | null;
  published_at: string | null;
  next: string | null;
  dramas: Body[];
  episodes: Body[];
  ranges: { from: number; to: number; access: string }[];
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
  body?: object;
}
export type Caller = (route: string, call?: Call) => Promise<Answer>;

const isBody = (value: unknown): value is Body => typeof value === "object" && value !== null;

function headersOf({ as, key: once, match, body }: Call): Headers {
  const headers = new Headers();
  if (as) headers.set("authorization", `Bearer ${as.token}`);
  if (once !== undefined) headers.set("idempotency-key", once);
  if (match !== undefined) headers.set("if-match", `"${match}"`);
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

export const freshHandle = (): string => `c${randomUUID().replaceAll("-", "").slice(0, 16)}`;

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
