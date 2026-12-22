// What a creator sees of the own dramas, and how a drama is written. Row security also shows everyone's released rows, so each
// query names the owner.
import type { PoolClient } from "pg";
import { DRAMA as LIMITS } from "@tribe/policy";
import type { DramaEdit, DramaInput } from "@tribe/validators";
import { MARKED } from "../shared";
import { Refused } from "./reply";
import { HELD_TEXTS, type HeldText, fit, passed } from "./texts";

/** The highest number a slot can have (0017), so also how many slots a drama has at most. */
export const LAST = LIMITS.maxEpisodes;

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
export interface OwnDrama extends Drama {
  /** New words that nobody else reads before they have passed (VD-223). */
  held_texts: HeldText[];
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
  held_texts: HeldText[];
}

const MEMBERS = `id, title, synopsis, language, genres, rating, descriptors, ai_made, free_episodes, completed,
  planned_episodes, listed, next_drama_id, state, held, release_at, published_at, revision, created_at, updated_at`;
/** Every member of an answer, the mark (0111) among them. */
export const DRAMA = `select ${MEMBERS}, to_jsonb(k) as mark, ${HELD_TEXTS("d.id")}
  from app.dramas d ${MARKED} where owner_id = (select app.me())`;

export async function ownDrama(c: PoolClient, id: string): Promise<OwnDrama> {
  const found = await c.query<OwnDrama>(`${DRAMA} and id = $1`, [id]);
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

/** The drama, locked, in the revision the caller last read. A caller with an older one gets the drama as it stands now. */
export async function current(c: PoolClient, id: string, revision: number): Promise<Drama> {
  const drama = await openDrama(c, id);
  if (drama.revision !== revision)
    throw new Refused("REVISION_CHANGED", { current: await ownDrama(c, id) });
  return drama;
}

export async function add(c: PoolClient, owner: string, body: DramaInput): Promise<string> {
  const made = await c.query<{ id: string }>(
    `insert into app.dramas (channel_id, owner_id, title, language, synopsis, genres, rating, descriptors, ai_made, free_episodes)
     select id, owner_id, $2, $3, $4, $5, $6, $7, $8, $9 from app.channels where owner_id = $1 returning id`,
    [
      owner,
      body.title,
      body.language,
      body.synopsis ?? "",
      body.genres ?? [],
      body.rating,
      body.descriptors ?? [],
      body.ai_made,
      body.free_episodes ?? 5,
    ],
  );
  const [row] = made.rows;
  if (!row) throw new Refused("CHANNEL_REQUIRED");
  await passed(c, { kind: "drama", id: row.id, language: body.language }, body);
  return row.id;
}

/** A member the caller left out stays as it is; null clears one that may be empty. */
export async function change(c: PoolClient, drama: Drama, body: DramaEdit): Promise<void> {
  // "Complete" said once more is said anew: an episode may have left since, and then the rule (0111) refuses it.
  if (body.completed === true)
    await c.query("update app.dramas set completed = false where id = $1 and completed", [
      drama.id,
    ]);
  const members =
    "title, language, synopsis, genres, rating, descriptors, ai_made, free_episodes, completed, planned_episodes, listed, next_drama_id";
  await c.query(
    `update app.dramas d set (${members}) = (select ${members} from jsonb_populate_record(d, $2::jsonb)) where id = $1`,
    [drama.id, JSON.stringify(await fit(c, drama, body))],
  );
}

/** The slots numbered `from` to `to`, whatever their state. */
export async function ownEpisodes(
  c: PoolClient,
  drama: string,
  { from, to }: { from: number; to: number } = { from: 1, to: LAST },
): Promise<{ episodes: Episode[] }> {
  const found = await c.query<Episode>(
    `select e.id, e.number, e.season, e.title, e.synopsis, e.rating, e.descriptors, e.state, e.held, video.ready as video_ready,
       case when e.state <> 'scheduled' then null
         when exists (select from app.strikes s where s.account_id = d.owner_id and s.voided_at is null and s.paused_until > e.release_at) then 'CHANNEL_PAUSED'
         when e.release_at < now() - interval '10 minutes' then 'RELEASE_MISSED'
         when not video.ready then 'VIDEO_NOT_READY'
         when app.episode_held(e) is not null then 'RELEASE_HELD'
         when e.number > 5 and first.missing <> '{}' then 'FREE_EPISODES_FIRST' end as waiting,
       e.release_at, e.published_at, e.revision, ${HELD_TEXTS("e.id")}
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
