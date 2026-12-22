// Guests who sign in (VD-506): what a phone sends, what one viewer holds in the database, the call that joins the two, and the
// written rule that the outcome is compared with.
import assert from "node:assert/strict";
import { api, beacon, creator, send, ticket } from "./beacon-lab.ts";
import {
  admin,
  ask,
  type Json,
  newDrama,
  read,
  type Row,
  rowsOf,
  type SeededAccount,
  wait,
} from "./drama-lab.ts";

export interface Place {
  position: number;
  finished: boolean;
  /** When it was watched, in ms. */
  at: number;
}
/** A drama on my list, and when it was put there, in ms. */
export interface Entry {
  drama: string;
  at: number;
}
export interface Holding {
  /** By episode. */
  places: Record<string, Place>;
  /** The top first. */
  list: Entry[];
}

/**
 * The written rule. For one episode the newest place wins, the account's own when both are of the same moment, and finished stays
 * finished. My list keeps the account's order; what only the guest had stands above it, in his order; the earliest day stays.
 */
export function ruled(guest: Holding, account: Holding): Holding {
  const places = { ...account.places };
  for (const [episode, place] of Object.entries(guest.places)) {
    const own = account.places[episode];
    const newest = own && own.at >= place.at ? own : place;
    places[episode] = { ...newest, finished: place.finished || own?.finished === true };
  }
  const own = account.list.map((entry) => entry.drama);
  const theirs = guest.list.map((entry) => entry.drama).filter((drama) => !own.includes(drama));
  const both = [...guest.list, ...account.list];
  const first = (drama: string) =>
    Math.min(...both.filter((entry) => entry.drama === drama).map((entry) => entry.at));
  const list = [...new Set([...theirs, ...own])].map((drama) => ({ drama, at: first(drama) }));
  return { places, list };
}

/** What stands in the database for this viewer. */
export async function held(viewer: string): Promise<Holding> {
  const places = await rowsOf(
    "select episode_id, position_ms as position, finished, seq::float8 as at from app.watch_state where viewer_id = $1",
    [viewer],
  );
  const list = await rowsOf(
    `select target_id as drama, round(extract(epoch from created_at) * 1000)::float8 as at from app.marks
     where account_id = $1 and kind = 'save' order by position`,
    [viewer],
  );
  const named = places.map(({ episode_id: episode, ...place }: Row) => [episode, place]);
  return { places: Object.fromEntries(named), list };
}

/** The records of these places, as a phone sends them. Answers the ticket they were sent with. */
export async function watch(
  viewer: string,
  places: Holding["places"],
  member = false,
): Promise<string> {
  const text = ticket(viewer, { member });
  const records = Object.entries(places).map(([episode, { position, finished, at }]) =>
    beacon({ episode, to: position, at, outcome: finished ? "finished" : "playing" }),
  );
  if (records.length === 0) return text;
  const { accepted } = await read(await send(text, records));
  assert.equal(accepted, records.length);
  return text;
}
/** An account's list of an earlier day, put there by hand. */
export async function save(account: string, list: readonly Entry[]): Promise<void> {
  await admin.query(
    `insert into app.marks (account_id, target_id, kind, created_at)
     select $1, drama, 'save', to_timestamp(at / 1000.0) from unnest($2::uuid[], $3::float8[]) with ordinality as t(drama, at, n) order by n desc`,
    [account, list.map((entry) => entry.drama), list.map((entry) => entry.at)],
  );
}
/** Released dramas of one episode. */
export async function dramas(
  n: number,
  more: object = {},
): Promise<{ id: string; episode: string }[]> {
  const all = [];
  for (let i = 0; i < n; i++) {
    const drama = await newDrama(creator.id, { released: 1, ...more });
    all.push({ id: String(drama.id), episode: String(drama.episodes[0].id) });
  }
  return all;
}

/** The call at a sign-in. A guest without a list sends no body. */
export const joining = (
  who: SeededAccount,
  text: string,
  { list, at = api }: { list?: readonly Entry[] | undefined; at?: typeof api } = {},
): Promise<Response> =>
  ask(at, "POST /api/v1/viewer/merge", {
    who,
    ticket: text,
    body: list && { sent: Date.now(), list },
  });
export const join = async (
  who: SeededAccount,
  text: string,
  list?: readonly Entry[],
): Promise<Json> => read(await joining(who, text, { list }));

/** Resolves when so many statements of the API's login wait for a lock. */
export async function stuck(n = 1): Promise<void> {
  const waiting =
    "select from pg_stat_activity where datname = current_database() and usename = 'app_user' and wait_event_type = 'Lock'";
  for (let i = 0; (await rowsOf(waiting)).length < n; i++) {
    assert.ok(i < 100, "nothing waits for a lock");
    await wait(5);
  }
}
