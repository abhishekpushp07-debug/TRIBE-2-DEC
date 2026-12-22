// VD-413 (plan 07): the one statement of a search. app.search_find gives ids in order; every card is read again here, under
// the rights of a guest and from the live rows, so a row of the search that is out of date can never show a drama.
import { db } from "../../db";
import { type SearchQuery, filtersOf } from "@tribe/validators";
import { Page } from "../edge";
import { type Asked, asks, corrected, signOf, wholeName } from "./search-ask";
import { typedIn } from "./search-bold";
import { offer } from "./search-empty";
import { type Card, SIZE, SIZES, cards, shown } from "./search-list";

const CARDS = 20;
const CHANNELS = 3;
/** Under a channel that was asked for by its name stand this many of its dramas. */
const OWN = 5;

/** The part of a channel's page that stands under its card: the same dramas in the same order. */
const OWN_DRAMAS = cards(
  `(select o.* from app.eligible_dramas o where o.channel_id = own.id and ($4 or o.rating <> 'UA16')
      order by o.published_at desc, o.id desc limit ${OWN}) e ${SIZE}`,
  "row_number() over (order by e.published_at desc, e.id desc)",
  SIZES,
);
const FOUND = cards(
  `found f join app.eligible_dramas e on e.id = f.drama_id and f.place <= ${CARDS}`,
  "f.place",
  "f.step, f.said, f.episodes, f.length_ms",
);

/**
 * $1 the steps, $2 the filters or '', $3 the sort column, $4 whether UA16 is asked for, $5 to $7 the step, the rank and the id
 * the page before ended with, $8 the key of the text, $9 its words, $10 the letters of a correction for those
 * that may be a slip, $11 each word by itself,
 * $12 the steps to a channel, $13 how many of them name one, $14 whether only channels are asked for, $15 the episode number or 0,
 * $16 what a page's mark begins with, $17 the steps that a whole name of a drama meets, for a UA16 one that is only told of.
 */
export const SEARCH = `
  with found as materialized (
    select * from app.search_find($1::text[]::tsquery[], nullif($2, '')::tsquery, $3, $4, coalesce($5, 0), $6, $7, ${CARDS + 1},
      $8, $9, $10::text[], $11::text[]::tsquery[]) with ordinality as f (drama_id, step, rank, said, episodes, length_ms, place)
  ), homes as materialized (
    select * from app.search_find_channels($12::text[]::tsquery[], case when $14 then $5 end, $6, $7, case when $14 then ${CARDS + 1} else ${CHANNELS} end)
      with ordinality as f (channel_id, step, rank, place)
  ), ends as (
    select step, rank, drama_id as id, place from found union all select step, rank, channel_id, place from homes where $14)
  select ${FOUND} as dramas, (
    select coalesce(json_agg(to_jsonb(own) - 'place' order by own.place), '[]') from (
      select own.*, own.step <= $13 as whole, case when own.place = 1 and own.step <= $13 then ${OWN_DRAMAS} else '[]' end as dramas from (
        select f.place, f.step, c.id, h.handle, c.name, coalesce(t.n, 0) as followers,
          (select count(*)::int from app.dramas d where d.channel_id = c.id and d.state = 'published' and not d.held and d.listed) as drama_count
        from homes f join app.channels c on c.id = f.channel_id and c.state = 'active'
        join app.handles h on h.channel_id = any (array[c.id]) and h.current
        left join app.target_counts t on t.target_id = c.id and t.metric = 'follows'
        where f.place <= ${CARDS}) own) own) as channels,
    (select $16 || '.' || e.step || '.' || e.rank || '.' || e.id from ends e where e.place = ${CARDS} and exists (select from ends where place = ${CARDS + 1})) as next,
    (select json_build_object('id', x.id, 'free', x.number <= d.free_episodes) from found f join app.episodes x on x.drama_id = f.drama_id
      join app.dramas d on d.id = x.drama_id where f.place = 1 and x.number = $15 and x.state = 'published' and not x.held) as episode,
    array(select e.id from app.search_find($17::text[]::tsquery[], nullif($2, '')::tsquery, 'quality', true, 0, null, null, ${CARDS + 1}) with ordinality as f (drama_id, step, rank, said, episodes, length_ms, place)
      join app.eligible_dramas e on e.id = f.drama_id and e.rating = 'UA16' order by f.place limit 1) as told`;

type Nullable<T> = T | null;
interface Hit extends Card {
  title_other: Nullable<{ name: string }>;
  step: number;
  said: Nullable<Nullable<string>[]>;
}
interface Channel {
  id: string;
  step: number;
  whole: boolean;
  dramas: Card[];
}
interface Found {
  dramas: Hit[];
  channels: Channel[];
  next: Nullable<string>;
  episode: Nullable<{ id: string; free: boolean }>;
  /** A UA16 drama with the text as its whole name, when nobody asked for UA16. */
  told: string[];
}
const hit = ({ step: _, said: __, ...card }: Hit): object => shown(card);
const withDramas = ({ step: _, dramas, ...channel }: Channel): object => ({
  ...channel,
  dramas: dramas.map(shown),
});

/** The text that was searched instead, when the first drama does not hold the typed words. */
function saidOf(asked: Asked, [first]: readonly Hit[]): Nullable<string> {
  const said = first?.said ?? [];
  return said.some((word) => word !== null) ? corrected(asked, said) : null;
}
/** The episode a text names, of the first drama; none when the number belongs to that drama's title. */
function episodeOf({ episode, named }: Asked, { dramas, episode: out }: Found): Nullable<object> {
  const [first] = dramas;
  if (episode === 0 || !first || first.step <= named) return null;
  if (!out) return { number: episode, state: "later", id: null };
  return { number: episode, state: out.free ? "free" : "locked", id: out.id };
}

const SORT = { best: "quality", newest: "released", watched: "watched" } as const;
const NONE: Found = { dramas: [], channels: [], next: null, episode: null, told: [] };
async function find(asked: SearchQuery): Promise<{ words: Asked; found: Found }> {
  const { dramas: words, channels } = await asks(asked);
  const facets = filtersOf(asked).map((filter) => `'#${filter}'`);
  const steps = words.steps.map((step) => (step === "" ? null : step));
  const [, step = null, rank = null, id = null] = asked.after?.split(".") ?? [];
  const place = [steps, facets.join(" & "), SORT[asked.sort], asked.ua16, step, rank, id];
  const near = [words.sound, words.words, words.slips, words.each];
  const only = asked.kind === "channels";
  const rest = [channels.steps, channels.named, only, words.episode, signOf(asked)];
  const name = "drama-search"; // planning it anew takes longer than most searches do
  const { rows } = await db().query<Found>({
    name,
    text: SEARCH,
    values: [...place, ...near, ...rest, wholeName(asked, words)],
  });
  return { words, found: rows[0] ?? NONE };
}

/** One page of a search. `without` is told when nothing was found. */
export async function answer(asked: SearchQuery, without: () => void): Promise<Page> {
  const { words, found } = await find(asked);
  const about = [...[...found.dramas, ...found.channels].map((one) => one.id), ...found.told];
  // The step after the near ones holds one title further away: it is offered, not shown.
  const [far] = found.dramas.filter((one) => one.step > words.steps.length + 1);
  const hits = far ? [] : found.dramas;
  const count = hits.length + found.channels.length + found.told.length;
  const none = asked.after === undefined && count === 0;
  if (none) without();
  const typed = await typedIn(words);
  const body = {
    q: asked.q,
    said: saidOf(words, hits),
    episode: episodeOf(words, { ...found, dramas: hits }),
    channels: found.channels.map(withDramas),
    dramas: hits.map((one) => ({ ...hit(one), typed: typed(one) })),
    next: found.next,
    age_step: found.told[0] ?? null,
    empty: none ? await offer(asked, words, far?.title ?? null) : null,
  };
  return new Page(body, { about });
}
