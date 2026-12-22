// What the tests of My List and of playlists share: dramas in bulk with their files, watched places, a second phone of one
// person, and a list read to its end.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { at, items, type Json, type Person, word, type World } from "./social-world.ts";

export const LIST = "/api/v1/me/list";
/** What an API needs to sign the addresses of pictures and videos. */
export const EDGE = {
  EDGE_SUPPLIER: "bunny",
  EDGE_BASE_URL: "http://127.0.0.1:9",
  EDGE_SIGNING_KEY: "a-zone-key-for-tests",
};

export interface Show {
  drama: string;
  episodes: string[];
}
/** `count` released dramas of one creator with `episodes` released episodes each, in the order of their ids. */
export async function shelf(
  w: World,
  owner: Person,
  [count, episodes]: readonly [number, number],
): Promise<Show[]> {
  const made = await w.admin.query<Show>(
    `with ch as (insert into app.channels as c (owner_id, name) values ($1, 'Test channel') on conflict (owner_id) do update set name = c.name returning id),
       d as (insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, published_at)
         select ch.id, $1, 'Secret title ' || n, 'hi', '{family}', 'U', false, 'published', now() from ch, generate_series(1, $2::int) n returning id),
       e as (insert into app.episodes (drama_id, owner_id, number, title, state, published_at)
         select d.id, $1, n, 'Secret part ' || n, 'published', now() from d, generate_series(1, $3::int) n returning id, drama_id, number)
     select drama_id as drama, array_agg(id order by number) as episodes from e group by 1 order by 1`,
    [owner.id, count, episodes],
  );
  return made.rows;
}
export const ids = (shows: readonly Show[]): string[] => shows.map((show) => show.drama);

/** Gives these dramas a cover each and every episode of theirs a finished video of 90 seconds. */
export async function files(w: World, dramas: readonly string[]): Promise<void> {
  const ready = `1, '{x}', 'k/' || gen_random_uuid(), 'ready', repeat('a', 64), 90000, replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{"v":1,"card":"card.jpg"}'`;
  const columns =
    "kind, bytes, checksums, object_key, state, sha256, duration_ms, package, digest, manifest";
  await w.admin.query(
    `with v as (insert into app.media_assets (owner_id, drama_id, episode_id, ${columns})
         select owner_id, drama_id, id, 'episode', ${ready} from app.episodes where drama_id = any ($1) and media_id is null returning id, episode_id)
     update app.episodes e set media_id = v.id from v where v.episode_id = e.id`,
    [dramas],
  );
  await w.admin.query(
    `with c as (insert into app.media_assets (owner_id, drama_id, ${columns})
         select owner_id, id, 'cover', ${ready} from app.dramas where id = any ($1) returning id, drama_id)
     update app.dramas d set cover_id = c.id from c where c.drama_id = d.id`,
    [dramas],
  );
}

/** Three more episodes and the like, out at one moment. */
export async function release(w: World, dramas: readonly string[], count: number): Promise<void> {
  await w.admin.query(
    `insert into app.episodes (drama_id, owner_id, number, state, published_at)
       select d.id, d.owner_id, (select max(number) from app.episodes e where e.drama_id = d.id) + n, 'published', now()
       from app.dramas d, generate_series(1, $2::int) n where d.id = any ($1)`,
    [dramas, count],
  );
}

export interface Place {
  episode: string;
  finished: boolean;
  /** When it was watched, in ms. */
  seq: number;
}
/** Where a person stands, as the intake of watch records keeps it (0019). */
export async function watched(w: World, who: Person, places: readonly Place[]): Promise<void> {
  await w.admin.query(
    `insert into app.watch_state (viewer_id, episode_id, position_ms, finished, seq)
       select $1, episode, 80000, finished, seq from json_to_recordset($2) as x(episode uuid, finished boolean, seq bigint)
     on conflict (viewer_id, episode_id) do update set finished = excluded.finished, seq = excluded.seq`,
    [who.id, JSON.stringify(places)],
  );
}

/** The same account signed in on another phone. */
export async function phone(w: World, { id }: Person): Promise<Person> {
  const token = randomBytes(32).toString("base64url");
  const made = await w.admin.query<{ id: string }>(
    `insert into app.sessions (account_id, generation, token_hash, device_hash, expires_at)
       values ($1, 1, $2, $2, now() + interval '1 hour') returning id`,
    [id, createHash("sha256").update(token).digest()],
  );
  return { id, token, session: made.rows[0]?.id ?? "" };
}

/** Puts these dramas into My List, one after the other: the last one stands on top. */
export async function save(w: World, who: Person, dramas: readonly string[]): Promise<void> {
  for (const drama of dramas)
    assert.equal((await w.call(`PUT /api/v1/me/dramas/${drama}/save`, who)).status, 200);
}

/** The answer of a list from its first page to its last: the first page's own words, and every card. */
export async function whole(
  w: World,
  who: Person | null,
  path: string,
): Promise<{ head: Json; cards: Json[] }> {
  const cards: Json[] = [];
  let head: Json = null;
  let end: string | null = null;
  do {
    const after = end === null ? "" : `${path.includes("?") ? "&" : "?"}after=${end}`;
    const page = await w.call(`GET ${path}${after}`, who);
    assert.equal(page.status, 200, page.text);
    head ??= page.body;
    cards.push(...items(page.body));
    end = at(page.body, "next") === null ? null : word(page.body, "next");
  } while (end !== null);
  return { head, cards };
}
export const dramas = (cards: readonly Json[]): string[] =>
  cards.map((card) => word(card, "drama_id"));
/** The dramas of My List in one of its orders. */
export const order = async (w: World, who: Person, query = ""): Promise<string[]> =>
  dramas((await whole(w, who, `${LIST}${query}`)).cards);

export interface Playlist {
  id: string;
  code: string;
  path: string;
}
/** A playlist under a fresh id. */
export async function playlist(w: World, who: Person, body: object): Promise<Playlist> {
  const id = randomUUID();
  const path = `/api/v1/me/playlists/${id}`;
  const made = await w.call(`PUT ${path}`, who, body);
  assert.equal(made.status, 200, made.text);
  return { id, code: word(made.body, "code"), path };
}

export const PUBLIC = "/api/v1/public/playlists";
/** Makes a playlist private, unlisted or public, and answers its code. */
export async function turn(
  w: World,
  who: Person,
  to: readonly [Playlist, string],
): Promise<string> {
  const [{ path }, visibility] = to;
  const saved = await w.call(`PUT ${path}`, who, { title: "Rainy days", visibility });
  assert.equal(saved.status, 200, saved.text);
  return word(saved.body, "code");
}
/** The process behind the edge keeps a page for 5 s at the most; a moved clock does not reach it. */
export const forgotten = (): Promise<void> => sleep(5_100);

/** Without a session and with an ended one a private route says no. The person's session ends here. */
export async function closed(w: World, who: Person, call: [string, unknown?]): Promise<void> {
  const [route, body] = call;
  await w.admin.query("update app.sessions set revoked_at = now() where id = $1", [who.session]);
  const answers = [await w.call(route, null, body), await w.call(route, who, body)];
  assert.deepEqual(
    answers.map((answer) => [answer.status, at(answer.body, "code")]),
    [
      [401, "NOT_AUTHENTICATED"],
      [401, "SESSION_EXPIRED"],
    ],
  );
}
/** A number from 0 up to and without `n`. */
export const random = (n: number): number => Math.floor(Math.random() * n);
