// VD-513: one playlist, for its owner and for everyone else, in one statement: its words and one page of its cards. The first
// page also says how many items there are and how many of them are away, how long the others run, and has the pictures of the
// first four dramas: 500 dramas of 60 episodes take 110 ms to add up, and a page of cards 8.
import type { PoolClient } from "pg";
import { db, withActor } from "../../db";
import type { Session } from "../../session";
import { Refused } from "../catalogue/reply";
import { Page } from "../edge";
import {
  CARD,
  CHANNEL,
  type Cover,
  LISTED,
  PAGE,
  type Row,
  THERE,
  cards,
  covers,
  pictures,
} from "./cards";
import type { Cursor } from "./input";

const RUNS = `case when e.id is null then (select sum(m.duration_ms) from app.episodes o join app.media_assets m on m.id = o.media_id
    where o.drama_id = d.id and o.state = 'published' and not o.held)
  else (select m.duration_ms from app.media_assets m where m.id = e.media_id) end`;
const sums = (there: string) => `(
  select json_build_object('size', count(*), 'away', count(*) filter (where d.id is null), 'duration_ms', coalesce(sum(${RUNS}) filter (where d.id is not null), 0))
  from app.playlist_items s ${there} where s.playlist_id = p.id)`;
const page = (there: string, shown: string) => `(
  select coalesce(json_agg(card), '[]') from (
    select ${CARD} from (select i.*, i.position as place from app.playlist_items i where i.playlist_id = p.id) s ${there} ${CHANNEL}
    where ($2::numeric is null or (s.place, s.item_id) > ($2::numeric, $3::uuid)) and ${shown}
    order by s.place, s.item_id limit ${String(PAGE)}) card)`;
const first = (sql: string) => `case when $2::numeric is null then ${sql} end`;
const read = (there: string, shown: string) =>
  `p.title, p.description, ${first(sums(there))} as sums, ${first(covers(there))} as covers, ${page(there, shown)} as cards`;

const OWN = `select p.visibility, p.code, p.revision, ${read(THERE, "true")} from app.playlists p where p.id = $1 and p.owner_id = $4`;
/** What is away is counted and never named. A list whose owner's channel is not there is not there either. */
const PUBLIC = `select json_build_object('id', o.id, 'handle', h.handle, 'name', o.name) as by, ${read(LISTED, "d.id is not null")}
  from app.playlists p join app.channels o on o.owner_id = p.owner_id and o.state = 'active'
  join app.handles h on h.channel_id = any (array[o.id]) and h.current where p.code = $1`;

interface Found {
  sums: object | null;
  covers: Cover[] | null;
  cards: Row[];
}
const shape = ({ sums: counted, covers: files, cards: rows, ...words }: Found, own: boolean) => ({
  ...words,
  ...counted,
  ...(files && { covers: pictures(files) }),
  ...cards(rows, own),
});

/** The page after `after` of a list of mine, or null when it is not mine. */
export async function ownPage(
  c: PoolClient,
  list: { id: string; owner: string; after: Cursor },
): Promise<object | null> {
  const { rows } = await c.query<Found>(OWN, [list.id, ...list.after, list.owner]);
  return rows[0] ? shape(rows[0], true) : null;
}
/** The page after `after` for whoever holds the code; a change of what it shows drops the copy that this process keeps. */
export async function publicPage(c: PoolClient, code: string, after: Cursor): Promise<Page | null> {
  await c.query("select set_config('try.list_code', $1, true)", [code]);
  const { rows } = await c.query<Found & { by: { id: string } }>(PUBLIC, [code, ...after]);
  const [found] = rows;
  if (!found) return null;
  const dramas = [...(found.covers ?? []), ...found.cards].map((shown) => shown.drama_id);
  return new Page(shape(found, false), { about: [found.by.id, ...dramas] });
}

const CHANGED =
  "update app.playlists set revision = revision + 1, updated_at = now() where id = $1 and owner_id = $2 returning revision";
/** One change of what is in my list. The list stays locked until it is done, and a refusal in it takes the new revision back. */
export const change = (
  me: Session,
  id: string,
  work: (c: PoolClient, revision: number) => Promise<unknown>,
): Promise<number> =>
  withActor(db(), me.ctx, async (c) => {
    const { rows } = await c.query<{ revision: number }>(CHANGED, [id, me.accountId]);
    if (!rows[0]) throw new Refused("NOT_FOUND");
    await work(c, rows[0].revision);
    return rows[0].revision;
  });
