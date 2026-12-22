// VD-402 (plan 07): the card of a drama in every answer that shows one: one piece of SQL, and what of it leaves the server. A
// drama therefore never says one thing in the feed and another on its channel.
import { coverPlay, freePlay } from "../playback/play";

/** Drama d is complete when all it plans is out (o.released), and without a plan when its creator says so. */
export const COMPLETE =
  "coalesce(d.planned_episodes <= o.released, d.completed and o.released > 0)";
const OUT = `(select count(*)::int as released from app.episodes x
      where x.drama_id = d.id and x.state = 'published' and not x.held)`;

/** The dramas of an array, in its order, that a list may show now. */
export const inOrder = (dramas: string): string =>
  `unnest(${dramas}) with ordinality as spot (id, place) join app.eligible_dramas e on e.id = spot.id`;

interface Wanted {
  /** A table named spot with the id and the place of each drama. */
  readonly spots: string;
  /** What is asked of the drama d and of what is out of it. */
  readonly where?: string;
  /** More columns, each after a comma. */
  readonly more?: string;
}
/**
 * The cards as JSON, in the order of their places. Captions and further sounds are those of the first episode's package, which
 * names only what is ready. A UA16 drama's episode has no package here (ruling 3). `any (array[…])`: with a plain = the planner
 * takes the slow index of the look-alike rule for the handle, 0.24 ms a card instead of 0.01.
 */
export const cardsOf = ({ spots, where = "true", more = "" }: Wanted): string => `(
  select coalesce(json_agg(to_jsonb(card) - 'place' order by card.place), '[]') from (
    select spot.place, d.id, d.title, d.language, coalesce(v.manifest -> 'captions', '[]') as captions,
      coalesce(v.manifest -> 'sounds', '[]') as sounds, d.genres, d.rating, d.descriptors, d.ai_made,
      case when ${COMPLETE} then 'complete' else 'running' end as mark, o.released, d.planned_episodes, d.free_episodes,
      d.published_at, coalesce(seen.n, 0) as views, json_build_object('id', c.id, 'handle', h.handle, 'name', c.name) as channel,
      (select json_build_object('package', m.package, 'manifest', m.manifest) from app.media_assets m
        where m.id = d.cover_id and m.state = 'ready') as cover,
      case when v.id is not null then json_build_object('id', one.id, 'number', 1, 'duration_ms', v.duration_ms,
        'poster', v.manifest ->> 'card', 'package', case when d.rating <> 'UA16' then v.package end) end as episode ${more}
    from ${spots}
    join app.dramas d on d.id = spot.id
    join app.channels c on c.id = d.channel_id
    join app.handles h on h.channel_id = any (array[c.id]) and h.current
    cross join lateral ${OUT} o
    left join app.episodes one on one.drama_id = d.id and one.number = 1 and one.state = 'published' and not one.held
    left join app.media_assets v on v.id = one.media_id and v.state = 'ready'
    left join app.target_counts seen on seen.target_id = d.id and seen.metric = 'views'
    where ${where}) card)`;

type Nullable<T> = T | null;
export interface Card {
  id: string;
  title: string;
  rating: string;
  channel: { id: string };
  cover: Nullable<{ package: string; manifest: unknown }>;
  episode: Nullable<{ package: Nullable<string> }>;
}
/** The card with addresses in place of packages. A `rating` of null shows the picture whatever the drama is rated. */
function addressed(card: Card, rating: Nullable<string>): object {
  const { id, cover, episode } = card;
  const picture = cover && {
    manifest: cover.manifest,
    play: coverPlay(id, cover.package, rating),
  };
  if (!episode) return { ...card, cover: picture };
  const { package: files, ...first } = episode;
  const play = files === null ? null : freePlay(id, files, card.rating);
  return { ...card, cover: picture, episode: { ...first, play } };
}
/** In a list: a UA16 drama has no picture. */
export const shown = (card: Card): object => addressed(card, card.rating);
/** For a viewer who has done the age step. */
export const shownGrown = (card: Card): object => addressed(card, null);
/** Whose change drops this process's copy of an answer at once. */
export const named = (cards: readonly Card[]): string[] =>
  cards.flatMap(({ id, channel }) => [id, channel.id]);
