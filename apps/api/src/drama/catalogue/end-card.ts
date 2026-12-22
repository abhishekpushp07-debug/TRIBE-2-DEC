// VD-609 (plan 07): what follows a drama: the creator's pick, then the newest live drama of the channel, then related ones. It
// lies in the drama's own page, so an ending asks nobody; the phone takes the first one its viewer has not finished.
import { db } from "../../db";
import { type Card, named } from "../feed/cards";
import { related } from "../feed/feed";
import { type Play, coverPlay } from "../playback/play";

const CARDS = 3;
/** After a UA16 drama the channel's next one may be UA16 too; the pick may always be. */
const OWN = `
    select next_drama_id as id, -2 as step, 0 as place from me where next_drama_id is not null
    union all
    select n.id, -1, 0 from me cross join lateral (select d.id from app.dramas d join app.eligible_dramas e on e.id = d.id
      where d.channel_id = me.channel_id and d.id <> me.id and d.id is distinct from me.next_drama_id and (d.rating <> 'UA16' or me.rating = 'UA16')
      order by d.published_at desc, d.id desc limit 1) n
    union all`;
const END_CARD = related(CARDS, OWN);

interface EndCard {
  id: string;
  title: string;
  rating: string;
  channel: Card["channel"];
  cover: { manifest: unknown; play: Play | null };
}
/** No entries: there is no other drama to show, so the phone shows the way home. `about`: whose change makes this one old. */
export async function endCard(drama: string): Promise<{ cards: EndCard[]; about: string[] }> {
  const { rows } = await db().query<{ dramas: (Card & { title: string })[] }>(END_CARD, [drama]);
  const dramas = rows[0]?.dramas ?? [];
  const cards = dramas.map(({ id, title, rating, channel, cover }) => ({
    id,
    title,
    rating,
    channel,
    cover: { manifest: cover.manifest, play: coverPlay(id, cover.package, rating) },
  }));
  return { cards, about: named(dramas) };
}
