// Plans and codes as their callers see them: one API process, a creator, and short ways to ask. Every answer comes back read.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { SeededAccount } from "@tribe/fixtures";
import { ask, boot, type Json, newAccount, newDrama, read, rowsOf } from "./drama-lab.ts";

/** A test file is not a crowd: only the limits it is about may stop it. */
export const LIMITS = { RATE_LIMIT_IP_PER_MIN: "1000000", RATE_LIMIT_PER_MIN: "100000" };
export const api = await boot(LIMITS);
export const creator = await newAccount();
// Only a channel with a handle has public pages.
await rowsOf(
  `with c as (insert into app.channels (owner_id, name) values ($1, 'Test') returning id)
   insert into app.handles (handle, channel_id) select $2, id from c`,
  [creator.id, `c${creator.id.replaceAll("-", "").slice(-16)}`],
);

export interface Answer {
  status: number;
  body: Json;
  headers: Headers;
}
export interface Call {
  who?: SeededAccount | null;
  body?: unknown;
  match?: number | undefined;
  /** True: a fresh Idempotency-Key. */
  key?: string | true;
  at?: typeof api;
  headers?: Record<string, string>;
}
/** One call, the creator's unless `who` says otherwise; null is nobody. */
export async function call(line: string, one: Call = {}): Promise<Answer> {
  const { who = creator, body, match, key, at = api } = one;
  const headers = { ...one.headers };
  if (match !== undefined) headers["if-match"] = `"${match}"`;
  if (key !== undefined) headers["idempotency-key"] = key === true ? randomUUID() : key;
  const answer = await ask(at, line, { ...(who && { who }), body, headers });
  return { status: answer.status, headers: answer.headers, body: await read(answer) };
}
export const told = ({ status, body }: Answer): [number, string] => [status, String(body.code)];

export interface Terms {
  from_episode: number;
  block_size: number | null;
  price_rupees: number;
  access_days: number | null;
}
export const TERMS: Terms = {
  from_episode: 6,
  block_size: null,
  price_rupees: 49,
  access_days: null,
};
const route = (drama: string) => `/api/v1/dramas/${drama}/plan`;
export const plan = (drama: string, one: Call = {}, at = ""): Promise<Answer> =>
  call(`GET ${route(drama)}${at === "" ? "" : `?at=${encodeURIComponent(at)}`}`, one);
/** Saves a plan or turns its switch, in the version last read unless `match` says otherwise. */
export async function change(drama: string, body: object, one: Call = {}): Promise<Answer> {
  const match = one.match ?? Number((await plan(drama)).body.versions?.[0]?.version ?? 0);
  return call(`PATCH ${route(drama)}`, { ...one, body, match });
}
export const save = (drama: string, terms: Partial<Terms> = {}): Promise<Answer> =>
  change(drama, { state: "planned", ...TERMS, ...terms });
export const turn = (drama: string, state: "on" | "off"): Promise<Answer> =>
  change(drama, { state });
export const stored = (drama: string): Promise<Json> =>
  rowsOf("select * from app.sell_plans where drama_id = $1 order by version", [drama]);
/** A drama with 8 episodes out that its creator sells. */
export async function onSale(terms: Partial<Terms> = {}): Promise<Json> {
  const drama = await newDrama(creator.id, { released: 8 });
  await save(drama.id, terms);
  assert.equal((await turn(drama.id, "on")).status, 200);
  return drama;
}
