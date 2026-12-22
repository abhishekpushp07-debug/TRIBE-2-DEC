// Dramas that came out in the past, plays of them as raw records for the real rollup, and the same records counted by hand: the
// written rule a second time, in plain steps, so that the two can be compared. Test data only.
import type { SeededAccount } from "@tribe/fixtures";
import {
  type Json,
  DAY,
  HOUR,
  admin,
  ask,
  boot,
  built,
  newAccount,
  newDrama,
  rowsOf,
  uuid,
  worker,
} from "./drama-lab.ts";

const { roll } = await built("apps/worker/dist/src/watch/rollup.js");
export const api = await boot();
export const creator: SeededAccount = await newAccount();

const INDIA = 330 * 60_000;
/** The India day of a moment, "2026-12-22". */
export const dayOf = (at: number): string => new Date(at + INDIA).toISOString().slice(0, 10);
/** A clock time of India so many days ago. */
export const clockTime = (daysAgo: number, time: string): number =>
  Date.parse(`${dayOf(Date.now() - daysAgo * DAY)}T${time}:00+05:30`);

export interface Out {
  id: string;
  at: number;
  episodes: { id: string; number: number; at: number }[];
}
interface Release {
  episodes?: number;
  owner?: string;
  durationMs?: number;
  /** When episode n came out, the drama's own moment when it is left out. */
  each?: (number: number) => number;
}
/** A drama that came out at this moment. The triggers rest meanwhile: a first release is never moved in real life. */
export async function released(at: number, more: Release = {}): Promise<Out> {
  const { episodes = 6, owner = creator.id, durationMs = 90_000, each = () => at } = more;
  const made: Json = await newDrama(owner, { released: episodes, durationMs });
  const out = { id: String(made.id), at, episodes: made.episodes.map(placed(each)) };
  await admin.query("begin");
  await admin.query("set local session_replication_role = replica");
  await admin.query("update app.dramas set published_at = $2 where id = $1", [
    out.id,
    new Date(at),
  ]);
  for (const episode of out.episodes)
    await admin.query("update app.episodes set published_at = $2 where id = $1", [
      episode.id,
      new Date(episode.at),
    ]);
  await admin.query("commit");
  return out;
}
const placed = (each: (number: number) => number) => (row: Json) => ({
  id: String(row.id),
  number: Number(row.number),
  at: each(Number(row.number)),
});

/** One record of a phone: `played` ms of picture up to the moment `at`. */
export interface Raw {
  viewer: string;
  episode: string;
  play: number;
  at: number;
  played: number;
  finished?: boolean;
  /** Ms since it arrived; an hour when it is left out. */
  ago?: number;
}
/** Stores raw records as the batch write does. */
export async function plant(records: readonly Raw[]): Promise<void> {
  const now = Date.now();
  const column = (read: (r: Raw) => unknown) => records.map(read);
  await admin.query(
    `insert into app.watch_events (day, happened, at, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, start_ms, stall_ms, source, outcome)
     select (at at time zone 'Asia/Kolkata')::date, happened, at, gen_random_uuid(), v, e, play, played, played, 0, played, 300, 0, 'feed', outcome
     from unnest($1::timestamptz[], $2::timestamptz[], $3::uuid[], $4::uuid[], $5::bigint[], $6::int[], $7::text[]) r(happened, at, v, e, play, played, outcome)`,
    [
      column((r) => new Date(r.at)),
      column((r) => new Date(now - (r.ago ?? HOUR))),
      column((r) => r.viewer),
      column((r) => r.episode),
      column((r) => r.play),
      column((r) => r.played),
      column((r) => (r.finished === true ? "finished" : "playing")),
    ],
  );
}
/** Counts all that is planted, as the worker does. */
export async function count(): Promise<void> {
  await admin.query(
    "update app.watch_rolls set done_to = now() - interval '3 hours', span_s = 1800",
  );
  let more = true;
  while (more) more = await roll(worker, "w-compare");
}

export interface Numbers {
  starts: number;
  views: number;
  played_ms: number;
  finishes: number;
}
const none = (): Numbers => ({ starts: 0, views: 0, played_ms: 0, finishes: 0 });
/** Where a record is counted: the day its play began, and its own moment. */
type Place = (at: { day: string; at: number; episode: string }) => string[];

/** What one viewer has done with one episode on one day. */
interface Seen {
  plays: Set<number>;
  ended: Set<number>;
  played: number;
}
/** The rule by hand. A play belongs to the day it began; ten plays a day count; the record that fills the third second is the view. */
export function byHand(records: readonly Raw[], place: Place): Map<string, Numbers> {
  const began = new Map<string, string>();
  const seen = new Map<string, Seen>();
  const out = new Map<string, Numbers>();
  for (const r of [...records].sort((a, b) => a.at - b.at)) {
    const own = `${r.viewer} ${r.episode} ${r.play}`;
    const day = began.get(own) ?? dayOf(r.at);
    began.set(own, day);
    const key = `${day} ${r.viewer} ${r.episode}`;
    const state = seen.get(key) ?? { plays: new Set(), ended: new Set(), played: 0 };
    seen.set(key, state);
    const added = one(state, r);
    if (added)
      for (const unit of place({ day, at: r.at, episode: r.episode }))
        out.set(unit, sum(out.get(unit) ?? none(), added));
  }
  return out;
}
/** What one record adds, or null when its play is beyond the tenth of the day. */
function one(state: Seen, r: Raw): Numbers | null {
  const isNew = !state.plays.has(r.play);
  if (isNew && state.plays.size === 10) return null;
  state.plays.add(r.play);
  const before = state.played;
  state.played += r.played;
  const ends = r.finished === true && !state.ended.has(r.play);
  if (ends) state.ended.add(r.play);
  return {
    starts: Number(isNew),
    views: Number(before < 3000 && state.played >= 3000),
    played_ms: r.played,
    finishes: Number(ends),
  };
}
export const sum = (a: Numbers, b: Numbers): Numbers => ({
  starts: a.starts + b.starts,
  views: a.views + b.views,
  played_ms: a.played_ms + b.played_ms,
  finishes: a.finishes + b.finishes,
});
export function total(all: Iterable<Numbers>): Numbers {
  let out = none();
  for (const one of all) out = sum(out, one);
  return out;
}

/** The same random numbers in every run. */
export function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
}
/** The number of the last play; each play has its own. */
export const plays = { last: 0 };
/** One whole play of some seconds as a phone tells it: a record every 30 s and one at the end. */
export function play(about: {
  viewer?: string;
  episode: string;
  at: number;
  seconds: number;
  finished?: boolean;
}): Raw[] {
  const { viewer = uuid(), episode, at, seconds, finished = false } = about;
  const number = ++plays.last;
  const parts = Math.max(1, Math.ceil(seconds / 30));
  return Array.from({ length: parts }, (_, i) => {
    const until = Math.min(seconds, (i + 1) * 30);
    return {
      viewer,
      episode,
      play: number,
      at: at + until * 1000,
      played: Math.round((until - i * 30) * 1000),
      finished: finished && i === parts - 1,
    };
  });
}

/** One GET as this person, or as nobody: its status and its answer. */
export async function get(
  path: string,
  who: SeededAccount | null = creator,
): Promise<{ status: number; body: Json }> {
  const reply = await ask(api, `GET /api/v1/me/studio/${path}`, who ? { who } : {});
  return { status: reply.status, body: JSON.parse(await reply.text()) };
}
export const counted = (sql: string, values: unknown[] = []): Promise<Json> => rowsOf(sql, values);
