// The card of a drama in a search answer (plan 07, VD-413): the card of every place, with its other title and its length.
import { cardsOf } from "./cards";

export { type Card, shown } from "./cards";

/**
 * `spots` is a table named spot with the id, the place and the length of each drama, `more` further columns. Everything is read
 * from the live rows, under the rights of a guest. $4 is whether UA16 is asked for.
 */
export const found = (spots: string, more = ""): string =>
  cardsOf({
    spots: `${spots} join app.eligible_dramas e on e.id = spot.id`,
    where: "$4 or d.rating <> 'UA16'",
    more: `, spot.length_ms, (select json_build_object('name', n.name, 'language', n.language) from app.search_names n
        where n.drama_id = d.id and n.kind = 'title' and not n.held) as title_other${more}`,
  });

/** The length of what is out of a drama, for lists that do not come from the search rows. */
export const lengthOf = (id: string): string => `(select coalesce(sum(m.duration_ms), 0)::bigint
  from app.episodes x join app.media_assets m on m.id = x.media_id
  where x.drama_id = ${id} and x.state = 'published' and not x.held) as length_ms`;
