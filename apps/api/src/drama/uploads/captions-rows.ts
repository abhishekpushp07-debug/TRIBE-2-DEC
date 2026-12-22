// VD-217. The versions of a caption track, always read and written as the drama's owner.
import type { PoolClient } from "pg";
import type { CaptionLine } from "@tribe/validators";
import { Refused } from "../catalogue/reply";
import { ownDrama } from "../catalogue/rows";

/** One track: a language of an episode. */
export interface Place {
  drama: string;
  episode: string;
  language: string;
}
export interface Version {
  version: number;
  /** "unchecked" until the worker has read the words; then "passed", or "held" or "waiting" with the numbers of the lines. */
  state: string;
  held_lines: number[];
  /** Null: this version took the track away. */
  lines: CaptionLine[] | null;
}
export interface Track extends Version {
  /** The version that everybody sees, or null. */
  live: number | null;
  versions: { version: number; state: string; at: string; by: string | null }[];
}

/** No episode is longer, so captions may come before their video. */
const DAY_MS = 86_400_000;
/** The length of the episode's video in ms. The episode is the caller's own, or there is none. */
export async function lengthOf(c: PoolClient, { drama, episode }: Place): Promise<number> {
  const { rows } = await c.query<{ ms: number | null }>(
    `select m.duration_ms as ms from app.episodes e left join app.media_assets m on m.id = e.media_id and m.state = 'ready'
     where e.id = $1 and e.drama_id = $2 and e.owner_id = (select app.me())`,
    [episode, drama],
  );
  const [found] = rows;
  if (!found) throw new Refused("NOT_FOUND");
  return found.ms ?? DAY_MS;
}

/** This version, or the newest. */
export async function versionOf(
  c: PoolClient,
  { episode, language }: Place,
  version: number | null = null,
): Promise<Version | undefined> {
  const { rows } = await c.query<Version>(
    `select version, state, held_lines, lines from app.caption_versions
     where episode_id = $1 and language = $2 and ($3::int is null or version = $3) order by version desc limit 1`,
    [episode, language, version],
  );
  return rows[0];
}

/** Far more than anybody mends by hand, and enough for a drama of a hundred episodes in every language. */
const A_DAY = 2000;
export async function addVersion(
  c: PoolClient,
  { episode, language }: Place,
  { version, lines }: Pick<Version, "version" | "lines">,
): Promise<Version> {
  const added = await c.query<Version>(
    `insert into app.caption_versions (episode_id, language, version, owner_id, lines)
     select $1, $2, $3, me, $4 from app.me() me where (select count(*) from app.caption_versions v
       where v.owner_id = me and v.created_at > now() - interval '1 day') < ${A_DAY}
     returning version, state, held_lines, lines`,
    [episode, language, version, lines && JSON.stringify(lines)],
  );
  const [made] = added.rows;
  if (!made) throw new Refused("UPLOAD_LIMIT", { day_max: A_DAY });
  return made;
}

const VERSIONS = 50;
const TRACK = `
  select n.version, n.state, n.held_lines, (select l.version from app.live_captions($1) l where l.language = $2) as live,
    (select o.lines from app.caption_versions o where o.episode_id = $1 and o.language = $2 and o.version = coalesce($3, n.version)) as lines,
    (select json_agg(v order by v.version desc) from (
      select h.version, case when h.lines is null then 'removed' else h.state end as state, h.created_at as at,
        (select c.name from app.channels c where c.owner_id = h.made_by) as by
      from app.caption_versions h where h.episode_id = $1 and h.language = $2 order by h.version desc limit ${VERSIONS}) v) as versions
  from (select * from app.caption_versions where episode_id = $1 and language = $2 order by version desc limit 1) n
  where n.lines is not null`;
/** The track with the lines of its newest version, or of the one that is asked for. */
export async function trackOf(c: PoolClient, place: Place, version: number | null): Promise<Track> {
  await lengthOf(c, place);
  const { rows } = await c.query<Track>(TRACK, [place.episode, place.language, version]);
  const [track] = rows;
  if (!track?.lines) throw new Refused("NOT_FOUND");
  return track;
}

/** Every track of a drama, without its lines. */
export async function tracksOf(c: PoolClient, drama: string): Promise<object[]> {
  await ownDrama(c, drama);
  const { rows } = await c.query<object>(
    `select e.id as episode_id, e.number, t.language, t.version, t.state, t.held_lines, live.version as live
     from app.episodes e
     cross join lateral (select distinct on (v.language) v.language, v.version, v.state, v.held_lines, v.lines is null as gone
       from app.caption_versions v where v.episode_id = e.id order by v.language, v.version desc) t
     left join lateral app.live_captions(e.id) live on live.language = t.language
     where e.drama_id = $1 and e.owner_id = (select app.me()) and not t.gone order by e.number, t.language`,
    [drama],
  );
  return rows;
}
