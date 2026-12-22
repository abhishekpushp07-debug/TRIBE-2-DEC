// VD-523: one post as a list shows it, wherever it stands: on the channel's page, in Following and with its creator.
import { percent } from "./percent";
import { picture, type Picture, PICTURES, type Stored } from "./post-pictures";

export interface Face {
  id: string;
  /** Its moment, for the page's end. */
  place: string;
  /** Null for whoever has not voted while the poll is open (app.poll_votes, 0034). */
  votes: number[] | null;
  pictures: Stored[];
}
export const FACE = `p.id, p.body as text, case when d.id is not null then jsonb_build_object('id', d.id, 'title', d.title) end as drama,
    ${PICTURES} as pictures, p.choices, p.closes_at, app.poll_votes(p.id)::int[] as votes, p.publish_at, p.edited_at is not null as edited,
    extract(epoch from p.publish_at)::text as place`;
/** Row security says the same to a stranger; a creator who reads a list for everybody must not find their own waiting ones there. */
export const SHOWN = `p.state = 'shown' and not p.held and p.publish_at <= now()
    and (p.pictures = '{}' or app.pictures_ready(p.id, p.pictures))`;
/** The next posts behind the page's end in $2 and $3, newest first. */
export const UNTIL = (
  count: number,
): string => `($2::numeric is null or (p.publish_at, p.id) < (to_timestamp($2::float8), $3::uuid))
  order by p.publish_at desc, p.id desc limit ${String(count)}`;

/** As everybody reads it. */
export const face = <T extends Face>(
  row: T,
): Omit<T, "pictures"> & { percent: number[] | null; pictures: Picture[] } => ({
  ...row,
  percent: percent(row.votes),
  pictures: row.pictures.map((one) => picture(row.id, one)),
});
