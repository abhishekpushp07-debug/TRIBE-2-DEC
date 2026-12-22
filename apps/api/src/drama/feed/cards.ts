// The card of a drama in every shared list: one piece of SQL, and what of it leaves the server.
import { coverPlay, freePlay } from "../playback/play";
import { type Counts, WALL, wall } from "../wall";

const file = (id: string) =>
  `(select json_build_object('package', m.package, 'manifest', m.manifest) from app.media_assets m where m.id = ${id})`;
/** Every planned episode of drama d is out. */
export const WHOLE = `d.completed and coalesce(d.planned_episodes, 1) <=
  (select count(*) from app.episodes o where o.drama_id = d.id and o.state = 'published' and not o.held)`;
/**
 * The cards of `spots`, a table named spot with an id and a place, as JSON in the order of the places. `where` may ask of the
 * drama d and of its row e in app.eligible_dramas. `any (array[…])`: with a plain = the planner takes the slow index of the
 * look-alike rule for the handle, 0.24 ms a card instead of 0.01. A UA16 drama's episode has no package here (ruling 3).
 */
export const cardsOf = (spots: string, where: string): string => `(
  select coalesce(json_agg(to_jsonb(card) - 'place' order by card.place), '[]') from (
    select spot.place, d.id, d.title, d.language, d.genres, d.rating, d.ai_made, d.completed, d.published_at,
      json_build_object('id', c.id, 'handle', h.handle, 'name', c.name) as channel, ${file("e.cover_id")} as cover, ${WALL} as wall,
      json_build_object('id', e.episode_id, 'number', 1, 'duration_ms', v.duration_ms, 'poster', v.manifest ->> 'card',
        'package', case when e.rating <> 'UA16' then v.package end) as episode
    from ${spots}
    join app.eligible_dramas e on e.id = spot.id
    join app.dramas d on d.id = e.id
    join app.channels c on c.id = e.channel_id
    join app.handles h on h.channel_id = any (array[c.id]) and h.current
    join app.media_assets v on v.id = e.media_id
    where ${where}) card)`;

interface File {
  package: string;
  manifest: unknown;
}
export interface Card {
  id: string;
  rating: string;
  channel: { id: string };
  cover: File;
  episode: { package: string | null };
  wall: Counts;
}
export function shown({ cover, episode, ...card }: Card): object {
  const { package: pack, ...first } = episode;
  return {
    ...card,
    age_step: card.rating === "UA16",
    wall: wall(card.wall),
    cover: { manifest: cover.manifest, play: coverPlay(card.id, cover.package, card.rating) },
    episode: { ...first, play: pack === null ? null : freePlay(card.id, pack, card.rating) },
  };
}
/** Whose change drops this process's copy of an answer at once. */
export const named = (cards: readonly Card[]): string[] =>
  cards.flatMap(({ id, channel }) => [id, channel.id]);
