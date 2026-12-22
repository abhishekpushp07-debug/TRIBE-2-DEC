// A catalogue for the feed's tests: channels and released dramas, many in one statement. Triggers are off while they are
// written, so a drama can also be planted in a state its creator could never reach.
import type { QueryResultRow } from "pg";
import type { Row, Stage } from "./drama.ts";

export interface Plant {
  channel: string;
  language?: string;
  genres?: string[];
  rating?: string;
  /** Released this many minutes ago. */
  minutes?: number;
}

async function quietly<T>(s: Stage, work: () => Promise<T>): Promise<T> {
  await s.seed("set session_replication_role = replica");
  try {
    return await work();
  } finally {
    await s.seed("set session_replication_role = origin");
  }
}

/** `count` channels, each with its own owner and handle. */
export async function channels(s: Stage, count: number): Promise<string[]> {
  const made = await s.seed(
    `with a as (insert into app.accounts (issuer, subject)
        select 'https://issuer.test', gen_random_uuid()::text from generate_series(1, $1::int) returning id),
      c as (insert into app.channels (owner_id, name) select id, 'Rang' from a returning id),
      h as (insert into app.handles (handle, channel_id)
        select 'c' || translate(left(replace(gen_random_uuid()::text, '-', ''), 20), '0123456789', 'ghijkpqstu'), id from c)
     select id from c`,
    [count],
  );
  return made.map((row) => row.id);
}

/** Dramas a guest can start now: listed, with a finished cover and a finished first episode. Their ids, in order. */
export async function plant(s: Stage, plants: readonly Plant[]): Promise<string[]> {
  const rows = plants.map((p, n) => ({
    n,
    language: "hi",
    genres: ["family"],
    rating: "U",
    minutes: n,
    ...p,
  }));
  const planted = await quietly(s, () =>
    s.seed(
      `with p as (select x.*, c.owner_id, now() - x.minutes * interval '1 minute' as at,
          uuidv7() as id, uuidv7() as cover, uuidv7() as episode, uuidv7() as video
        from json_to_recordset($1) as x(n int, channel uuid, language text, genres json, rating text, minutes float)
        join app.channels c on c.id = x.channel),
      d as (insert into app.dramas (id, channel_id, owner_id, title, language, genres, rating, descriptors, ai_made, state,
          published_at, cover_id)
        select id, channel, owner_id, 'Drama ' || n, language, array(select json_array_elements_text(genres)), rating,
          '{themes}', false, 'published', at, cover from p),
      e as (insert into app.episodes (id, drama_id, owner_id, number, state, published_at, media_id)
        select episode, id, owner_id, 1, 'published', at, video from p),
      m as (insert into app.media_assets (id, owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256,
          duration_ms, package, digest, manifest)
        select file.id, owner_id, p.id, file.episode, file.kind, 1, '{x}', file.id::text, 'ready', encode(sha256(file.id::text::bytea), 'hex'), 90000,
          replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{"card":"card.jpg"}'
        from p, lateral (values (p.cover, null, 'cover'), (p.video, p.episode, 'episode')) file (id, episode, kind))
      select id from p order by n`,
      [JSON.stringify(rows)],
    ),
  );
  return planted.map((row) => row.id);
}

/** One statement with triggers off, to plant what no login could write. */
export const force = (s: Stage, sql: string, values: readonly unknown[] = []): Promise<Row[]> =>
  quietly(s, () => s.seed(sql, values));

export const HOUR = 3_600_000;
export const MINUTE = 60_000;
/** `n` values made from their index. */
export const times = <T>(n: number, make: (i: number) => T): T[] =>
  Array.from({ length: n }, (_, i) => make(i));

export interface List extends QueryResultRow {
  kind: string;
  language: string;
  genre: string;
  version: number;
  dramas: string[];
  built_at: Date;
}
export async function listsOf(s: Stage): Promise<List[]> {
  const read = "select * from app.feed_lists order by kind, language, genre, version";
  return (await s.admin.query<List>(read)).rows;
}
