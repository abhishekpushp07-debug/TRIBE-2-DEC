// The live page of a creator (VD-615): many raw plays written in one statement, the rollup over them, and the page as he reads it.
import assert from "node:assert/strict";
import { beforeEach } from "node:test";
import {
  type Ask,
  admin,
  ask,
  boot,
  built,
  HOUR,
  type Json,
  newDrama,
  read,
  rowOf,
  type SeededAccount,
  uuid,
  worker,
} from "./drama-lab.ts";
import { creator, now, plays } from "./roll-lab.ts";

const { foldHours } = await built("apps/worker/dist/src/watch/live.js");
export const api = await boot({ RATE_LIMIT_IP_PER_MIN: "1000000", RATE_LIMIT_PER_MIN: "1000000" });
export const MINUTE = 60_000;

/** One raw record: `at` is when it happened, in ms, and it arrived `took` ms later. */
export interface Seen {
  episode: string;
  viewer: string;
  at: number;
  watched: number;
  play?: number;
  took?: number;
}
export type Record = Required<Seen>;
export async function plant(seen: readonly Seen[]): Promise<Record[]> {
  const rows = seen.map((one) => ({ took: 0, play: ++plays.last, ...one, id: uuid() }));
  await admin.query(
    `insert into app.watch_events (day, happened, at, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, start_ms, stall_ms, source, first, outcome)
     select (arrived at time zone 'Asia/Kolkata')::date, happened, arrived, id, viewer, episode, play, watched, watched, 0, watched, 300, 0, 'feed', 'feed', 'playing'
     from json_to_recordset($1) as x (id uuid, viewer uuid, episode uuid, play bigint, watched int, at float, took float),
       lateral (select to_timestamp(at / 1000) as happened, to_timestamp((at + took) / 1000) as arrived) t`,
    [JSON.stringify(rows)],
  );
  return rows;
}
/** Folds every hour that is old enough, and lets the old rows go. */
export async function foldAll(): Promise<void> {
  let more = true;
  while (more) more = await foldHours(worker, "w-live");
}

type Numbers = (number | null)[];
export interface Words {
  en: string;
  hi: string;
}
interface Best {
  drama_id: string;
  episode_id: string;
  number: number;
  title: string;
  views: number;
}
export interface Span {
  from: string;
  state: "told" | "few" | "quiet";
  views: Numbers;
  watched_ms: Numbers;
  total: { views: number; watched_ms: number };
  best: Best[];
  note: Words | null;
}
export interface Live {
  ends_at: string;
  state: "counted" | "late" | "waiting";
  line: Words;
  minutes: Span;
  hours: Span;
  releases: { at: string; drama_id: string; from: number; to: number }[];
  followers: { count: number; as_of: string };
  days: { views: number; watched_ms: number; live_views: number; note: Words | null }[];
}
/** A sentence in both languages, to look for a word in. */
export const said = (words: Words | null): string => `${words?.en ?? ""} ${words?.hi ?? ""}`;
const known = new Map<string, string>();
export async function channelOf({ id }: SeededAccount): Promise<string> {
  const kept = known.get(id);
  if (kept !== undefined) return kept;
  const row = await rowOf("select id from app.channels where owner_id = $1", [id]);
  known.set(id, String(row.id));
  return String(row.id);
}
/** A drama that came out so many ms ago, with all its episodes. */
export async function outSince(drama: Json, ago: number): Promise<Json> {
  await admin.query("set session_replication_role = replica");
  const at = "published_at = now() - $2::float * interval '1 ms'";
  await admin.query(`update app.dramas set ${at} where id = $1`, [drama.id, ago]);
  await admin.query(`update app.episodes set ${at} where drama_id = $1`, [drama.id, ago]);
  await admin.query("set session_replication_role = origin");
  return drama;
}
export async function live(
  scope: { drama?: string; episode?: string } = {},
  more: Ask = { who: creator },
): Promise<Response> {
  const query = new URLSearchParams(scope).toString();
  const route = `/api/v1/studio/channels/${await channelOf(creator)}/live`;
  return ask(api, `GET ${route}${query && `?${query}`}`, more);
}
export async function page(scope?: { drama?: string; episode?: string }): Promise<Live> {
  const answer = await live(scope);
  const body: Json = await read(answer);
  assert.equal(answer.status, 200, JSON.stringify(body));
  return body;
}

type Slots = readonly [from: number, step: number, count: number];
/** What the page must say in each slot, worked out from the raw records alone: a view falls where the third second was watched. */
export function recount(
  records: readonly Record[],
  episodes: readonly string[],
  [from, step, count]: Slots,
): { views: number[]; watched_ms: number[] } {
  const slots = Array.from({ length: count }, () => ({ views: 0, watched: 0 }));
  const before = new Map<number, number>();
  for (const { play, episode, at, watched } of records.toSorted((a, b) => a.at - b.at)) {
    const had = before.get(play) ?? 0;
    before.set(play, had + watched);
    const slot = episodes.includes(episode) ? slots[Math.floor((at - from) / step)] : undefined;
    if (!slot) continue;
    slot.watched += watched;
    slot.views += Number(had < 3000 && had + watched >= 3000);
  }
  return { views: slots.map((slot) => slot.views), watched_ms: slots.map((slot) => slot.watched) };
}
/** The ids of the episodes of a drama. */
export const episodesOf = (drama: Json): string[] =>
  drama.episodes.map((episode: Json) => String(episode.id));
export { creator, now } from "./roll-lab.ts";

const LONG = 96 * HOUR;
beforeEach(async () => {
  await outSince(now.drama, LONG);
});
/** One more drama of the creator, out for four days like that of the test. */
export const another = async (released = 5): Promise<Json> =>
  outSince(await newDrama(creator.id, { released, durationMs: 40_000 }), LONG);
export const some = (n: number): string[] => Array.from({ length: n }, uuid);
/** One play of each viewer, all begun within `step` ms from `from` on; each arrives within a minute. */
export const crowd = (
  episode: string,
  viewers: readonly string[],
  [from, step]: readonly [number, number],
): Required<Omit<Seen, "play">>[] =>
  viewers.map((viewer, i) => ({
    episode,
    viewer,
    at: from + ((i * 7919) % step),
    watched: 2000 + ((i * 1543) % 40_000),
    took: (i * 2311) % 50_000,
  }));
/** The slots of a span that have a bar. */
export const bars = ({ views }: Span): number[] => views.filter((n) => n !== null);
