// What a creator sees of the own dramas. Row security also shows everyone's released rows, so each query names the owner.
import type { PoolClient } from "pg";
import { Refused } from "./reply";

type Nullable<T> = T | null;
export interface Drama {
  id: string;
  title: string;
  synopsis: string;
  language: string;
  genres: string[];
  rating: Nullable<string>;
  descriptors: string[];
  ai_made: Nullable<boolean>;
  /** The label is on and its creator cannot take it off: staff said so, a file does, or the drama is out. */
  ai_locked: boolean;
  free_episodes: number;
  completed: boolean;
  planned_episodes: Nullable<number>;
  /** False: the link works, no public list names it. */
  listed: boolean;
  next_drama_id: Nullable<string>;
  state: string;
  held: boolean;
  release_at: Nullable<Date>;
  published_at: Nullable<Date>;
  revision: number;
  created_at: Date;
  updated_at: Date;
}
export interface Episode {
  id: string;
  number: number;
  season: number;
  title: string;
  synopsis: string;
  /** Null: the drama's own. */
  rating: Nullable<string>;
  descriptors: string[];
  state: string;
  held: boolean;
  video_ready: boolean;
  /** What keeps a scheduled episode from going out: a code of the error catalogue, or null. */
  waiting: Nullable<string>;
  release_at: Nullable<Date>;
  published_at: Nullable<Date>;
  revision: number;
}

const MEMBERS = `id, title, synopsis, language, genres, rating, descriptors, ai_made, free_episodes, completed,
  planned_episodes, listed, next_drama_id, state, held, release_at, published_at, revision, created_at, updated_at,
  coalesce(ai_made and (ai_locked or published_at is not null or app.file_says_ai(d)), false) as ai_locked`;
export const DRAMA = `select ${MEMBERS} from app.dramas d where owner_id = (select app.me())`;

export async function ownDrama(c: PoolClient, id: string): Promise<Drama> {
  const found = await c.query<Drama>(`${DRAMA} and id = $1`, [id]);
  const drama = found.rows[0];
  if (!drama) throw new Refused("NOT_FOUND");
  return drama;
}

/** The drama, locked until the transaction ends: everything a creator does to one drama happens in turn. */
export async function openDrama(c: PoolClient, id: string): Promise<Drama> {
  const found = await c.query<Drama & { channel: string }>(
    `select ${MEMBERS}, (select c.state from app.channels c where c.id = d.channel_id) as channel
     from app.dramas d where owner_id = (select app.me()) and id = $1 for no key update`,
    [id],
  );
  const drama = found.rows[0];
  if (!drama) throw new Refused("NOT_FOUND");
  if (drama.channel !== "active") throw new Refused("CHANNEL_SUSPENDED");
  if (drama.state === "removed") throw new Refused("REMOVED_BY_PLATFORM");
  return drama;
}

/** The slots numbered `from` to `to`, whatever their state. */
export async function ownEpisodes(
  c: PoolClient,
  drama: string,
  { from, to }: { from: number; to: number } = { from: 1, to: 500 },
): Promise<{ episodes: Episode[] }> {
  const found = await c.query<Episode>(
    `select e.id, e.number, e.season, e.title, e.synopsis, e.rating, e.descriptors, e.state, e.held, video.ready as video_ready,
       case when e.state <> 'scheduled' then null
         when e.release_at < now() - interval '10 minutes' then 'RELEASE_MISSED'
         when not video.ready then 'VIDEO_NOT_READY'
         when e.number > 5 and first.missing <> '{}' then 'FREE_EPISODES_FIRST' end as waiting,
       e.release_at, e.published_at, e.revision
     from app.dramas d
     cross join lateral (select app.five_missing(d.id) as missing) first
     join app.episodes e on e.drama_id = d.id
     cross join lateral (select exists (select from app.media_assets m
       where m.id = e.media_id and m.state = 'ready') as ready) video
     where d.id = $1 and d.owner_id = (select app.me()) and e.number between $2 and $3
     order by e.number`,
    [drama, from, to],
  );
  return { episodes: found.rows };
}
