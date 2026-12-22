// VD-413 (plan 07): the one statement of a search. app.search_find gives ids in order; every card is read again here, under
// the rights of a guest and from the live rows, so a row of the search that is out of date can never show a drama.
import { db } from "../../db";
import { Page } from "../edge";
import { freePlay } from "../playback/play";
import type { Asked, Asks } from "./search-ask";

const CARDS = 20;
const CHANNELS = 3;
/** Under a channel that was asked for by its name stand this many of its dramas. */
const OWN = 5;

/** `d` are the columns of one drama; `from` names its id, `where` and `order` belong to the list. */
const cards = (from: string, order: string, more = "") => `(
  select coalesce(json_agg(to_jsonb(card) - 'place' order by card.place), '[]') from (
    select ${order} as place, d.id, d.title, d.language, d.genres, d.rating, d.completed, d.published_at, ${more}
      (select json_build_object('name', n.name, 'language', n.language) from app.search_names n
        where n.drama_id = d.id and n.kind = 'title' and not n.held) as title_other,
      json_build_object('id', c.id, 'handle', h.handle, 'name', c.name) as channel,
      (select json_build_object('package', m.package, 'manifest', m.manifest) from app.media_assets m where m.id = e.cover_id) as cover
    from ${from}
    join app.dramas d on d.id = e.id
    join app.channels c on c.id = e.channel_id
    join app.handles h on h.channel_id = c.id and h.current
    where $4 or e.rating <> 'UA16') card)`;

/** The part of a channel's page that stands under its card: the same dramas in the same order. */
const OWN_DRAMAS = cards(
  `(select o.* from app.eligible_dramas o where o.channel_id = own.id and ($4 or o.rating <> 'UA16')
      order by o.published_at desc, o.id desc limit ${OWN}) e
    cross join lateral (select count(*)::int as episodes, coalesce(sum(m.duration_ms), 0)::bigint as length_ms from app.episodes x
      left join app.media_assets m on m.id = x.media_id where x.drama_id = e.id and x.state = 'published' and not x.held) size`,
  "row_number() over (order by e.published_at desc, e.id desc)",
  "size.episodes, size.length_ms,",
);

/**
 * $1 the steps, $2 the filters or '', $3 the sort column, $4 whether UA16 is asked for, $5 to $7 the step, the rank and the id
 * the page before ended with, $8 the key of the text, $9 its words, $10 which of them may be a slip, $11 each word by itself,
 * $12 the steps to a channel, $13 how many of them name one, $14 whether only channels are asked for, $15 the episode number or 0,
 * $16 what a page's mark begins with.
 */
export const SEARCH = `
  with found as materialized (
    select * from app.search_find($1::text[]::tsquery[], nullif($2, '')::tsquery, $3, $4, coalesce($5, 0), $6, $7, ${CARDS + 1},
      $8, $9, $10, $11::text[]::tsquery[]) with ordinality as f (drama_id, step, rank, said, episodes, length_ms, place)
  ), homes as materialized (
    select * from app.search_find_channels($12::text[]::tsquery[], case when $14 then $5 end, $6, $7, case when $14 then ${CARDS + 1} else ${CHANNELS} end)
      with ordinality as f (channel_id, step, rank, place)
  ), ends as (
    select step, rank, drama_id as id, place from found union all select step, rank, channel_id, place from homes where $14)
  select ${cards("found f join app.eligible_dramas e on e.id = f.drama_id and f.place <= " + String(CARDS), "f.place", "f.step, f.said, f.episodes, f.length_ms,")} as dramas, (
    select coalesce(json_agg(to_jsonb(own) - 'place' order by own.place), '[]') from (
      select own.*, case when own.place = 1 and own.step <= $13 then ${OWN_DRAMAS} else '[]' end as dramas from (
        select f.place, f.step, c.id, h.handle, c.name, coalesce(t.n, 0) as followers,
          (select count(*)::int from app.dramas d where d.channel_id = c.id and d.state = 'published' and not d.held and d.listed) as drama_count
        from homes f join app.channels c on c.id = f.channel_id and c.state = 'active'
        join app.handles h on h.channel_id = c.id and h.current
        left join app.target_counts t on t.target_id = c.id and t.metric = 'follows'
        where f.place <= ${CARDS}) own) own) as channels,
    (select $16 || '.' || e.step || '.' || e.rank || '.' || e.id from ends e where e.place = ${CARDS} and exists (select from ends where place = ${CARDS + 1})) as next,
    (select json_build_object('id', x.id, 'free', x.number <= d.free_episodes) from found f join app.episodes x on x.drama_id = f.drama_id
      join app.dramas d on d.id = x.drama_id where f.place = 1 and x.number = $15 and x.state = 'published' and not x.held) as episode`;

type Nullable<T> = T | null;
interface Card {
  id: string;
  step: number;
  said: Nullable<string[]>;
  cover: { package: string; manifest: unknown };
}
interface Channel {
  id: string;
  step: number;
  dramas: Card[];
}
interface Found {
  dramas: Card[];
  channels: Channel[];
  next: Nullable<string>;
  episode: Nullable<{ id: string; free: boolean }>;
}
const shown = ({ step: _, said: __, cover, ...card }: Card): object => ({
  ...card,
  cover: { manifest: cover.manifest, play: freePlay(card.id, cover.package) },
});
const withDramas = ({ step: _, dramas, ...channel }: Channel): object => ({
  ...channel,
  dramas: dramas.map(shown),
});

/** The words that were searched instead, when the first drama does not hold the typed ones. */
const saidIn = ([first]: readonly Card[]): Nullable<string> => first?.said?.join(" ") ?? null;
/** The episode a text names, of the first drama; none when the number belongs to that drama's title. */
function episodeOf({ episode, named }: Asked, { dramas, episode: out }: Found): Nullable<object> {
  const [first] = dramas;
  if (episode === 0 || !first || first.step <= named) return null;
  if (!out) return { number: episode, state: "later", id: null };
  return { number: episode, state: out.free ? "free" : "locked", id: out.id };
}

export interface Search extends Asks {
  readonly q: string;
  readonly onlyChannels: boolean;
  readonly filters: readonly string[];
  readonly sort: "quality" | "released" | "watched";
  readonly ua16: boolean;
  /** Stands before the mark of the next page. */
  readonly sign: string;
  /** The step, the rank and the id the page before ended with; none for the first page. */
  readonly after: readonly string[];
}
export async function searchPage(search: Search): Promise<Page> {
  const { q, dramas, channels, filters, sort, ua16, after } = search;
  const facets = filters.map((filter) => `'#${filter}'`).join(" & ");
  const steps = dramas.steps.map((step) => (step === "" ? null : step));
  const [step = null, rank = null, id = null] = after;
  const place = [steps, facets, sort, ua16, step, rank, id];
  const near = [dramas.sound, dramas.words, dramas.loose, dramas.each];
  const { onlyChannels, sign } = search;
  const rest = [channels.steps, channels.named, onlyChannels, dramas.episode, sign];
  const name = "drama-search"; // planning it anew takes longer than most searches do
  const values = [...place, ...near, ...rest];
  const { rows } = await db().query<Found>({ name, text: SEARCH, values });
  const [found = { dramas: [], channels: [], next: null, episode: null }] = rows;
  const body = {
    q,
    said: saidIn(found.dramas),
    episode: episodeOf(dramas, found),
    channels: found.channels.map(withDramas),
    dramas: found.dramas.map(shown),
    next: found.next,
    empty: null,
  };
  return new Page(body, { about: [...found.dramas, ...found.channels].map((one) => one.id) });
}
