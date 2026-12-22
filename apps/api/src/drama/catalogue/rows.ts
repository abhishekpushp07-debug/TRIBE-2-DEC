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
  free_episodes: number;
  completed: boolean;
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
  state: string;
  held: boolean;
  video_ready: boolean;
  /** What keeps a scheduled episode from going out: a code of the error catalogue, or null. */
  waiting: Nullable<string>;
  release_at: Nullable<Date>;
  published_at: Nullable<Date>;
  revision: number;
}

export const DRAMA = `select id, title, synopsis, language, genres, rating, descriptors, ai_made, free_episodes,
    completed, state, held, release_at, published_at, revision, created_at, updated_at
  from app.dramas where owner_id = (select app.me())`;

export async function ownDrama(c: PoolClient, id: string): Promise<Drama> {
  const found = await c.query<Drama>(`${DRAMA} and id = $1`, [id]);
  const drama = found.rows[0];
  if (!drama) throw new Refused("NOT_FOUND");
  return drama;
}

/** The drama, locked until the transaction ends: everything a creator does to one drama happens in turn. */
export async function openDrama(c: PoolClient, id: string): Promise<Drama> {
  const found = await c.query<Drama>(`${DRAMA} and id = $1 for no key update`, [id]);
  const drama = found.rows[0];
  if (!drama) throw new Refused("NOT_FOUND");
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
    `select e.id, e.number, e.season, e.title, e.state, e.held, video.ready as video_ready,
       case when e.state <> 'scheduled' then null
         when not video.ready then 'VIDEO_NOT_READY'
         when e.number > d.free_episodes and first.released < 5 then 'FREE_EPISODES_FIRST' end as waiting,
       e.release_at, e.published_at, e.revision
     from app.dramas d
     cross join lateral (select count(*) as released from app.episodes f
       where f.drama_id = d.id and f.number <= 5 and f.published_at is not null) first
     join app.episodes e on e.drama_id = d.id
     cross join lateral (select exists (select from app.media_assets m
       where m.id = e.media_id and m.state = 'ready') as ready) video
     where d.id = $1 and d.owner_id = (select app.me()) and e.number between $2 and $3
     order by e.number`,
    [drama, from, to],
  );
  return { episodes: found.rows };
}
