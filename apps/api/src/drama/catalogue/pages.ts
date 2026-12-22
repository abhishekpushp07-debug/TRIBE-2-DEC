// VD-108, VD-118 to VD-120 (plan 07): what everyone sees. Each page is one statement as app_user with no actor, so row
// security shows it only what a guest may see, and each member is named here: a new column never becomes public by itself.
import { db } from "../../db";
import { type Play, freePlay } from "../playback/play";

const DRAMAS = 30;
const CARDS = 50;

type Nullable<T> = T | null;
/** A finished picture or video whose package is public. */
interface File {
  package: string;
  manifest: unknown;
}
interface Shown {
  manifest: unknown;
  play: Play | null;
}
const shown = (drama: string, file: Nullable<File>): Nullable<Shown> =>
  file && { manifest: file.manifest, play: freePlay(drama, file.package) };

const file = (column: "cover_id" | "trailer_id") =>
  `(select json_build_object('package', m.package, 'manifest', m.manifest)
     from app.media_assets m where m.id = d.${column} and m.state = 'ready')`;
const VISIBLE = "d.state = 'published' and not d.held";
/** A list never names a drama its creator took off the lists; the link to it works. */
const LISTED = `${VISIBLE} and d.listed`;
const CHANNEL_CARD = "json_build_object('id', c.id, 'handle', h.handle, 'name', c.name)";
const CHANNEL_OF_D = `join app.channels c on c.id = d.channel_id and c.state = 'active'
  join app.handles h on h.channel_id = c.id and h.current`;

interface DramaCard {
  id: string;
  title: string;
  language: string;
  genres: string[];
  rating: string;
  ai_made: boolean;
  completed: boolean;
  published_at: string;
  cover: Nullable<File>;
  cursor: string;
}
interface ChannelPage {
  id: string;
  handle: string;
  name: string;
  bio: string;
  drama_count: number;
  dramas: DramaCard[];
}
/** $1 is any handle the channel ever had; $2 and $3 are the last drama of the page before. */
export const CHANNEL = `
  select c.id, now.handle, c.name, c.bio,
    (select count(*)::int from app.dramas d where d.channel_id = c.id and ${LISTED}) as drama_count,
    (select coalesce(json_agg(card), '[]') from (
      select d.id, d.title, d.language, d.genres, d.rating, d.ai_made, d.completed, d.published_at,
        (extract(epoch from d.published_at) * 1000000)::bigint || '.' || d.id as cursor, ${file("cover_id")} as cover
      from app.dramas d
      where d.channel_id = c.id and ${LISTED}
        and ($2::bigint is null or (d.published_at, d.id) < (timestamptz 'epoch' + $2::bigint * interval '1 microsecond', $3::uuid))
      order by d.published_at desc, d.id desc limit ${DRAMAS + 1}) card) as dramas
  from app.handles h
  join app.channels c on c.id = h.channel_id and c.state = 'active'
  join app.handles now on now.channel_id = c.id and now.current
  where h.handle = $1`;

export async function channelPage(
  handle: string,
  after: readonly string[],
): Promise<object | null> {
  const [, at = null, id = null] = after;
  const found = await db().query<ChannelPage>(CHANNEL, [handle, at, id]);
  const page = found.rows[0];
  if (!page) return null;
  const dramas = page.dramas.slice(0, DRAMAS);
  const last = page.dramas.length > DRAMAS ? dramas.at(-1) : undefined;
  return {
    ...page,
    dramas: dramas.map(({ cursor: _, cover, ...card }) => ({
      ...card,
      cover: shown(card.id, cover),
    })),
    next: last?.cursor ?? null,
  };
}

interface EpisodeCard {
  id: string;
  number: number;
  season: number;
  title: string;
  duration_ms: Nullable<number>;
  free: boolean;
  share: Nullable<string>;
  /** Both only for a free episode: the poster lies inside the package, which stays shut for a locked one. */
  poster: Nullable<string>;
  package: Nullable<string>;
}
/** The released episodes of drama d after number $2, one more than a page. */
const EPISODE_CARDS = `(select coalesce(json_agg(card), '[]') from (
  select e.id, e.number, e.season, e.title, m.duration_ms, free, s.code as share,
    case when free then m.manifest ->> 'card' end as poster, case when free then m.package end as package
  from app.episodes e
  cross join lateral (select e.number <= d.free_episodes as free) wall
  left join app.media_assets m on m.id = e.media_id and m.state = 'ready'
  left join app.share_codes s on s.drama_id = e.drama_id and s.episode_id = e.id
  where e.drama_id = d.id and e.number > $2 and e.state = 'published' and not e.held
  order by e.number limit ${CARDS + 1}) card)`;

function episodePage(
  drama: string,
  found: readonly EpisodeCard[],
): { episodes: object[]; next: Nullable<number> } {
  const page = found.slice(0, CARDS);
  const episodes = page.map(({ package: files, ...card }) =>
    card.free ? { ...card, play: files === null ? null : freePlay(drama, files) } : card,
  );
  return { episodes, next: found.length > CARDS ? (page.at(-1)?.number ?? null) : null };
}

interface DramaPage {
  id: string;
  cover: Nullable<File>;
  trailer: Nullable<File>;
  episodes: EpisodeCard[];
}
/** `total` is the highest number that went out, so a missing number shows as a gap and a draft is never counted. */
export const DRAMA = `
  select d.id, d.title, d.synopsis, d.language, d.genres, d.rating, d.descriptors, d.ai_made, d.free_episodes, d.completed,
    d.published_at, ${CHANNEL_CARD} as channel, ${file("cover_id")} as cover, ${file("trailer_id")} as trailer,
    (select s.code from app.share_codes s where s.drama_id = d.id and s.episode_id is null) as share,
    counts.total, counts.released, ${EPISODE_CARDS} as episodes
  from app.dramas d ${CHANNEL_OF_D}
  cross join lateral (select coalesce(max(e.number), 0) as total, count(*)::int as released
    from app.episodes e where e.drama_id = d.id and e.state = 'published' and not e.held) counts
  where d.id = $1 and ${VISIBLE}`;

export async function dramaPage(id: string): Promise<object | null> {
  const found = await db().query<DramaPage>(DRAMA, [id, 0]);
  const page = found.rows[0];
  if (!page) return null;
  const files = { cover: shown(id, page.cover), trailer: shown(id, page.trailer) };
  return { ...page, ...files, ...episodePage(id, page.episodes) };
}

export const EPISODES = `select ${EPISODE_CARDS} as episodes from app.dramas d ${CHANNEL_OF_D}
  where d.id = $1 and ${VISIBLE}`;

export async function moreEpisodes(id: string, after: number): Promise<object | null> {
  const found = await db().query<Pick<DramaPage, "episodes">>(EPISODES, [id, after]);
  const page = found.rows[0];
  return page ? episodePage(id, page.episodes) : null;
}

interface SharePage {
  drama_id: string;
  cover: Nullable<File>;
}
export const SHARE = `
  select d.id as drama_id, d.title, ${CHANNEL_CARD} as channel, ${file("cover_id")} as cover,
    case when e.id is not null then
      json_build_object('id', e.id, 'number', e.number, 'title', e.title, 'free', e.number <= d.free_episodes) end as episode
  from app.share_codes s
  join app.dramas d on d.id = s.drama_id and ${VISIBLE} ${CHANNEL_OF_D}
  left join app.episodes e on e.id = s.episode_id and e.state = 'published' and not e.held
  where s.code = $1 and (s.episode_id is null or e.id is not null)`;

export async function sharePage(code: string): Promise<object | null> {
  const found = await db().query<SharePage>(SHARE, [code]);
  const page = found.rows[0];
  return page ? { ...page, cover: shown(page.drama_id, page.cover) } : null;
}
