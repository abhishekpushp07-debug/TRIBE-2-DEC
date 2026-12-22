// VD-108, VD-118 to VD-120 (plan 07): what everyone sees. Each page is one statement as app_user with no actor, so row
// security shows it only what a guest may see, and each member is named here: a new column never becomes public by itself.
import { awayOf } from "@tribe/validators";
import { db } from "../../db";
import { Gone, Page, type Reason } from "../edge";
import { type Play, coverPlay, freePlay } from "../playback/play";
import { type Counts, WALL, wall } from "../wall";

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
/** A list never shows the picture of a UA16 drama; its own page does, beside the age step. */
const shown = (drama: string, cover: Nullable<File>, rating: Nullable<string>): Nullable<Shown> =>
  cover && { manifest: cover.manifest, play: coverPlay(drama, cover.package, rating) };
/** Ruling 3: nothing of a UA16 drama plays from a shared answer. Its address comes with the pass, after the age step. */
const playable = (rating: string, drama: string, files: Nullable<string>): Nullable<Play> =>
  files === null ? null : freePlay(drama, files, rating);

export const AWAY = "select x.drama_id as about, x.reason from app.departures x where x.id = $1";
/** By any handle the channel ever had. */
export const AWAY_HANDLE = `select x.channel_id as about, x.reason
  from app.handles h join app.departures x on x.id = h.channel_id where h.handle = $1`;
/** The drama's own reason comes before its episode's. */
export const AWAY_CODE = `select x.drama_id as about, x.reason
  from app.share_codes s join app.departures x on x.id in (s.drama_id, s.episode_id)
  where s.code = $1 order by x.id = s.drama_id desc limit 1`;
/** Why something is not on show any more, or null for what never went out. */
async function departed(statement: string, value: string): Promise<Nullable<Gone>> {
  const found = await db().query<{ about: string; reason: Reason }>(statement, [value]);
  const left = found.rows[0];
  return left ? new Gone(left.reason, [left.about]) : null;
}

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
): Promise<Nullable<Page>> {
  const [, at = null, id = null] = after;
  const found = await db().query<ChannelPage>(CHANNEL, [handle, at, id]);
  const page = found.rows[0];
  if (!page) return departed(AWAY_HANDLE, handle);
  const dramas = page.dramas.slice(0, DRAMAS);
  const last = page.dramas.length > DRAMAS ? dramas.at(-1) : undefined;
  const cards = dramas.map(({ cursor: _, cover, ...card }) => ({
    ...card,
    cover: shown(card.id, cover, card.rating),
  }));
  const about = [page.id, ...dramas.map((drama) => drama.id)];
  return new Page({ ...page, dramas: cards, next: last?.cursor ?? null }, { about });
}

interface EpisodeCard {
  id: string;
  number: number;
  season: number;
  title: string;
  duration_ms: Nullable<number>;
  free: boolean;
  share: Nullable<string>;
  /** What its creator wrote beside a new video, and nothing else tells viewers that it is one. */
  note: Nullable<string>;
  /** Only for a free episode. The poster lies inside the package, which stays shut for a locked one. */
  synopsis: Nullable<string>;
  poster: Nullable<string>;
  package: Nullable<string>;
}
/** The released episodes of drama d after number $2. */
const episodeCards = (limit: number) => `(select coalesce(json_agg(card), '[]') from (
  select e.id, e.number, e.season, e.title, m.duration_ms, m.note, free, s.code as share,
    case when free then e.synopsis end as synopsis, case when free then m.manifest ->> 'card' end as poster, case when free then m.package end as package
  from app.episodes e
  cross join lateral (select e.number <= d.free_episodes as free) wall
  left join app.media_assets m on m.id = e.media_id and m.state = 'ready'
  left join app.share_codes s on s.drama_id = e.drama_id and s.episode_id = e.id
  where e.drama_id = d.id and e.number > $2 and e.state = 'published' and not e.held
  order by e.number limit ${limit}) card)`;
/** One more than a page, to know whether another follows. */
const EPISODE_CARDS = episodeCards(CARDS + 1);

interface Cards {
  readonly id: string;
  readonly rating: string;
  readonly episodes: readonly EpisodeCard[];
}
function episodePage({ id, rating, episodes: found }: Cards): {
  episodes: object[];
  next: Nullable<number>;
} {
  const page = found.slice(0, CARDS);
  const episodes = page.map(({ package: files, synopsis, note, ...rest }) => {
    const card = note === null ? rest : { ...rest, note };
    return card.free ? { ...card, synopsis, play: playable(rating, id, files) } : card;
  });
  return { episodes, next: found.length > CARDS ? (page.at(-1)?.number ?? null) : null };
}

interface DramaPage extends Cards {
  channel: { id: string };
  cover: Nullable<File>;
  trailer: Nullable<File>;
  /** The next release, when the page changes by itself. */
  until: Nullable<Date>;
  free_episodes: number;
  runs: [number, number][];
  seasons: [number, number][];
  away: number[];
  wall: Counts;
}
const OUT = "e.drama_id = d.id and e.state = 'published' and not e.held";
/** VD-409.03: every number that is out, as runs, and where each season begins: all a phone needs to know what comes next. */
const RUNS = `(select coalesce(json_agg(json_build_array(first, last) order by first), '[]') from (
    select min(number) as first, max(number) as last from (
      select e.number, e.number - row_number() over (order by e.number) as run from app.episodes e where ${OUT}) n group by run) r)`;
const SEASONS = `(select coalesce(json_agg(json_build_array(season, first) order by first), '[]') from (
    select season, min(number) as first from went group by 1) s)`;
/** Every number that ever went out, once: `total` is the highest of them, `away` those that are gone (0106). No draft is named. */
export const DRAMA = `
  with went as (
    select number, season, true as is_out from app.episodes where drama_id = $1 and state = 'published' and not held
    union all select number, season, false from app.gaps($1))
  select d.id, d.title, d.synopsis, d.language, d.genres, d.rating, d.descriptors, d.ai_made, d.free_episodes, d.completed,
    d.planned_episodes, d.published_at, d.rating = 'UA16' as age_step, app.next_release(d.id) as until,
    (select n.id from app.dramas n where n.id = d.next_drama_id and n.state = 'published' and not n.held
      and (d.rating = 'UA16' or n.rating <> 'UA16')) as next_drama_id, ${CHANNEL_CARD} as channel, ${file("cover_id")} as cover, ${file("trailer_id")} as trailer,
    (select s.code from app.share_codes s where s.drama_id = d.id and s.episode_id is null) as share,
    counts.*, ${WALL} as wall, ${RUNS} as runs, ${SEASONS} as seasons, ${EPISODE_CARDS} as episodes
  from app.dramas d ${CHANNEL_OF_D}
  cross join (select coalesce(max(number), 0) as total, count(*) filter (where is_out)::int as released,
    coalesce(json_agg(number order by number) filter (where not is_out), '[]') as away from went) counts
  where d.id = $1 and ${VISIBLE}`;

export async function dramaPage(id: string): Promise<Nullable<Page>> {
  const found = await db().query<DramaPage>(DRAMA, [id, 0]);
  const drama = found.rows[0];
  if (!drama) return departed(AWAY, id);
  const { until, cover, trailer, runs: released, seasons, ...page } = drama;
  const order = { free: page.free_episodes, released, seasons, next_at: until };
  const play = playable(page.rating, id, trailer?.package ?? null);
  const files = {
    cover: shown(id, cover, null),
    trailer: trailer && { manifest: trailer.manifest, play },
  };
  return new Page(
    {
      ...page,
      ...files,
      order,
      away: page.away.map(awayOf),
      wall: wall(page.wall),
      ...episodePage(page),
    },
    { about: [id, page.channel.id], until },
  );
}

export const EPISODES = `select d.id, d.rating, ${CHANNEL_CARD} as channel, app.next_release(d.id) as until, ${EPISODE_CARDS} as episodes
  from app.dramas d ${CHANNEL_OF_D}
  where d.id = $1 and ${VISIBLE}`;

export async function moreEpisodes(id: string, after: number): Promise<Nullable<Page>> {
  const found = await db().query<DramaPage>(EPISODES, [id, after]);
  const page = found.rows[0];
  if (!page) return departed(AWAY, id);
  return new Page(episodePage(page), { about: [id, page.channel.id], until: page.until });
}

/** VD-312. The five after an episode; none when the drama is at its end. */
const NEXT = `select d.id, d.rating, d.completed, c.id as channel, app.next_release(d.id) as until, ${WALL} as wall, ${episodeCards(5)} as episodes
  from app.dramas d join app.channels c on c.id = d.channel_id and c.state = 'active'
  where d.id = $1 and ${VISIBLE}`;
interface NextPage extends Cards {
  completed: boolean;
  channel: string;
  until: Nullable<Date>;
  wall: Counts;
}

export async function nextEpisodes(id: string, after: number): Promise<Nullable<Page>> {
  const found = await db().query<NextPage>(NEXT, [id, after]);
  const page = found.rows[0];
  if (!page) return departed(AWAY, id);
  const { completed, rating, channel, until } = page;
  const body = { completed, age_step: rating === "UA16", wall: wall(page.wall) };
  return new Page(
    { episodes: episodePage(page).episodes, ...body },
    { about: [id, channel], until },
  );
}

interface SharePage {
  drama_id: string;
  rating: string;
  channel: { id: string };
  cover: Nullable<File>;
  wall: Counts;
}
export const SHARE = `
  select d.id as drama_id, d.rating, d.title, ${CHANNEL_CARD} as channel, ${file("cover_id")} as cover, ${WALL} as wall,
    case when e.id is not null then
      json_build_object('id', e.id, 'number', e.number, 'title', e.title, 'free', e.number <= d.free_episodes) end as episode
  from app.share_codes s
  join app.dramas d on d.id = s.drama_id and ${VISIBLE} ${CHANNEL_OF_D}
  left join app.episodes e on e.id = s.episode_id and e.state = 'published' and not e.held
  where s.code = $1 and (s.episode_id is null or e.id is not null)`;

export async function sharePage(code: string): Promise<Nullable<Page>> {
  const found = await db().query<SharePage>(SHARE, [code]);
  const row = found.rows[0];
  if (!row) return departed(AWAY_CODE, code);
  const { rating, ...page } = row;
  const about = [page.drama_id, page.channel.id];
  const cover = shown(page.drama_id, page.cover, rating);
  return new Page({ ...page, cover, wall: wall(page.wall) }, { about });
}
