// The card of a drama in a search answer (plan 07, VD-413): read from the live rows, under the rights of a guest.
import { coverPlay } from "../playback/play";
import { MARK, MARKED } from "../shared";
import { type Counts, WALL, wall } from "../wall";

/**
 * A list of cards as JSON. `from` gives one row `e` of app.eligible_dramas for each drama, `place` its place in the list, and
 * `more` further columns. $4 is whether UA16 is asked for. `any (array[…])`: with a plain = the planner takes the slow index
 * of the look-alike rule, 1.6 ms for each card.
 */
export const cards = (from: string, place: string, more: string): string => `(
  select coalesce(json_agg(to_jsonb(card) - 'place' order by card.place), '[]') from (
    select ${place} as place, d.id, d.title, d.language, d.genres, d.rating, ${MARK}, d.published_at, ${WALL} as wall, ${more},
      (select json_build_object('name', n.name, 'language', n.language) from app.search_names n
        where n.drama_id = d.id and n.kind = 'title' and not n.held) as title_other,
      json_build_object('id', c.id, 'handle', h.handle, 'name', c.name) as channel,
      (select json_build_object('package', m.package, 'manifest', m.manifest) from app.media_assets m where m.id = e.cover_id) as cover
    from ${from}
    join app.dramas d on d.id = e.id ${MARKED}
    join app.channels c on c.id = e.channel_id
    join app.handles h on h.channel_id = any (array[c.id]) and h.current
    where $4 or e.rating <> 'UA16') card)`;

/** What is out of drama `e`, for lists that do not come from the search rows. */
export const SIZE = `cross join lateral (select count(*)::int as episodes, coalesce(sum(m.duration_ms), 0)::bigint as length_ms
  from app.episodes x left join app.media_assets m on m.id = x.media_id
  where x.drama_id = e.id and x.state = 'published' and not x.held) size`;
export const SIZES = "size.episodes, size.length_ms";

export interface Card {
  id: string;
  title: string;
  rating: string;
  cover: { package: string; manifest: unknown };
  wall: Counts;
}
export const shown = ({ cover, ...card }: Card): object => ({
  ...card,
  wall: wall(card.wall),
  cover: { manifest: cover.manifest, play: coverPlay(card.id, cover.package, card.rating) },
  typed: null,
});
