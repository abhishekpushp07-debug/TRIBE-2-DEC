// VD-512, VD-513: the card of a drama, or of one episode, in the lists that viewers make. Every read asks for the present state:
// what went away is one fixed word (rulings 20 and 43) and nothing of what it was.
import { coverPlay } from "../playback/play";
import { type Page, paged } from "./input";

export const PAGE = 50;

/** What is there now of the rows s of a list: the drama d, and e when the row is a single episode. */
export const THERE = `left join app.episodes e on e.id = s.episode_id and e.state = 'published' and not e.held
  left join app.dramas d on d.id = s.drama_id and d.state = 'published' and not d.held and (s.episode_id is null or e.id is not null)`;
/** The same for a list that everyone reads: a drama its creator took off the lists stands in none of them (0020). */
export const LISTED = `${THERE} and d.listed`;

const COVER = `(select json_build_object('package', m.package, 'manifest', m.manifest) from app.media_assets m where m.id = d.cover_id and m.state = 'ready')`;
/** Access that somebody was given waits for the drama to come back; the row says so while it is away. */
const KEPT = `exists (select from app.grants g where g.account_id = (select app.me()) and g.drama_id = s.drama_id
  and g.revoked_at is null and (g.valid_until is null or g.valid_until > now()))`;
/** What the drama's mark says (VD-118.05), not what its creator said. */
const COMPLETED =
  "case when d.id is not null then (select k.word = 'complete' from app.drama_mark(d) k) end";
/** The columns of a card; needs one of the joins above and the channel c. */
export const CARD = `s.item_id, s.drama_id, s.place::text as place,
  case when d.id is not null and e.id is not null then json_build_object('id', e.id, 'number', e.number, 'title', e.title, 'free', e.number <= d.free_episodes) end as episode,
  case when d.id is null then coalesce(app.gone_reason(s.drama_id), app.gone_reason(s.episode_id), 'unavailable') end as gone,
  d.id is null and ${KEPT} as access_kept, d.title, d.language, d.rating, ${COMPLETED} as completed, c.id as channel_id, c.name as channel, ${COVER} as cover`;
export const CHANNEL = "left join app.channels c on c.id = d.channel_id and c.state = 'active'";

/** The pictures of the first four dramas that are there, for the list p of app.playlists. A UA16 drama lends none (ruling 3). */
export const covers = (there: string): string => `(
  select coalesce(json_agg(json_build_object('drama_id', x.id, 'package', x.package, 'manifest', x.manifest) order by x.place), '[]')
  from (select d.id, m.package, m.manifest, min(s.position) as place from app.playlist_items s ${there}
    join app.media_assets m on m.id = d.cover_id and m.state = 'ready'
    where s.playlist_id = p.id and d.rating <> 'UA16' group by d.id, m.id order by place limit 4) x)`;

interface File {
  package: string;
  manifest: unknown;
}
export type Cover = File & { drama_id: string };
export interface Row {
  item_id: string;
  drama_id: string;
  rating: string | null;
  cover: File | null;
  place: string;
}
const picture = (drama: string, file: File, rating: string | null): object => ({
  manifest: file.manifest,
  play: coverPlay(drama, file.package, rating),
});
export const pictures = (files: readonly Cover[]): object[] =>
  files.map((file) => picture(file.drama_id, file, null));
/** One page of cards. The owner of a list has chosen its dramas, so he alone sees the picture of a UA16 one. */
export function cards(rows: Row[], own: boolean): Page<object> {
  const { items, next } = paged(rows, PAGE, (row) => row.item_id);
  const shown = items.map(({ cover, ...card }) => ({
    ...card,
    cover: cover && picture(card.drama_id, cover, own ? null : card.rating),
  }));
  return { items: shown, next };
}
