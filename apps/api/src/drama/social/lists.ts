// VD-512: my list is the saves, in the order the viewer gave them, or by when they were added or last watched. Opening a drama
// clears its New mark on every phone.
import { Body, Controller, Get, Param, Put, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import type { PoolClient } from "pg";
import { ListQuery, PlaceInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { asMember } from "../feed/member";
import { CARD, CHANNEL, PAGE, type Row, THERE, cards } from "./cards";
import { caller, pageEnd, reply, sentBody } from "./input";

/** A list whose rows can be moved: given its key as $1, the rows that show, those that hold a place, and what names one. */
interface Shelf {
  table: string;
  rows: string;
  placed: string;
  id: string;
}
const SAVES: Shelf = {
  table: "app.marks",
  rows: "account_id = $1 and kind = 'save'",
  placed: "account_id = $1 and kind in ('save', 'cleared')", // what an Undo may bring back keeps its place (0140)
  id: "target_id",
};
export const ITEMS: Shelf = {
  table: "app.playlist_items",
  rows: "playlist_id = $1",
  placed: "playlist_id = $1",
  id: "item_id",
};

/** When each drama of $1 was last watched; like in "continue watching", an episode swiped past does not count. */
const WATCHED = `left join (select e.drama_id, max(w.seq) as at from app.viewer_places w join app.episodes e on e.id = w.episode_id
    where w.viewer_id = $1 and (w.finished or w.position_ms >= 30000) group by e.drama_id) w on w.drama_id = m.target_id`;
/** A number that grows down the list. What was never watched follows by its date. */
const ORDERS = {
  own: { place: "m.position", join: "" },
  added: { place: "-extract(epoch from m.created_at)", join: "" },
  watched: { place: "coalesce(-w.at, 1e13 - extract(epoch from m.created_at))", join: WATCHED },
} as const;
const page = ({ place, join }: { place: string; join: string }) => `
  with mine as (select m.target_id as item_id, m.target_id as drama_id, null::uuid as episode_id, ${place} as place, greatest(m.created_at, m.opened_at) as since
      from app.marks m ${join} where m.account_id = $1 and m.kind = 'save'),
    s as materialized (select * from mine where $2::numeric is null or (place, item_id) > ($2::numeric, $3::uuid) order by place, item_id limit ${String(PAGE)})
  select ${CARD}, d.id is not null and exists (select from app.releases r where r.drama_id = d.id and r.released_at > s.since) as new
  from s ${THERE} ${CHANNEL} order by s.place, s.item_id`;
const OPENED =
  "update app.marks set opened_at = now() where account_id = $1 and target_id = $2 and kind = 'save'";

/** Places stand this far apart, so some 30 moves fit into one gap before the list is numbered anew. */
const STEP = "4294967296";
const move = ({ table, rows, placed, id }: Shelf) => {
  const others = `from ${table} where ${placed} and ${id} <> $2`;
  return `with before as (select position as p from ${table} where ${rows} and ${id} <> $2 and ${id} = $3::uuid),
      gap as (select (select p from before) as p,
        (select min(position) ${others} and ($3::uuid is null or position > (select p from before))) as n),
      spot as (select case when p is null and n is null then 0 when n is null then p + ${STEP} when p is null then n - ${STEP}
        when n - p > 1 then p + (n - p) / 2 end as place from gap where $3::uuid is null or p is not null),
      moved as (update ${table} set position = spot.place from spot
        where ${rows} and ${id} = $2 and spot.place is not null returning 1)
    select exists (select from moved) as done, exists (select from spot where place is null) as tight`;
};
const renumber = ({ table, placed, id }: Shelf) => `update ${table} t set position = x.place
  from (select ${id} as id, row_number() over (order by position, ${id}) * ${STEP} as place from ${table} where ${placed}) x
  where ${placed} and t.${id} = x.id`;

/** The lock of 0031: one change of a list's places at a time. */
export async function lockPlaces(c: PoolClient, key: string): Promise<void> {
  await c.query("select pg_advisory_xact_lock(hashtextextended($1::text, 31))", [key]);
}
/** Puts one item right behind another, or on top. False when either is not in the list. */
export async function placeOn(
  c: PoolClient,
  shelf: Shelf,
  to: { key: string; item: string; after: string | null },
): Promise<boolean> {
  const once = async () => {
    const values = [to.key, to.item, to.after];
    const { rows } = await c.query<{ done: boolean; tight: boolean }>(move(shelf), values);
    return rows[0];
  };
  await lockPlaces(c, to.key);
  const first = await once();
  if (first?.tight !== true) return first?.done === true;
  await c.query(renumber(shelf), [to.key]);
  const second = await once();
  return second?.done === true;
}

@Controller("api/v1/me/list")
export class ListController {
  @Get()
  async read(@Query() query: Record<string, unknown>, @Res() res: Response): Promise<void> {
    const session = caller(res);
    const sent = session && sentBody(res, ListQuery, query);
    const after = sent && pageEnd(res, query.after, "place");
    if (!after) return;
    const values = [session.accountId, ...after];
    const { rows } = await asMember(session, (c) => c.query<Row>(page(ORDERS[sent.sort]), values));
    res.status(200).json(cards(rows, true));
  }

  @Put(":id/place")
  async place(@Param("id") id: string, @Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    const sent = session && sentBody(res, PlaceInput, body);
    if (!sent) return;
    const to = { key: session.accountId, item: id, after: sent.after };
    const done = await withActor(db(), session.ctx, (c) => placeOn(c, SAVES, to));
    reply(res, done ? { on: true } : null);
  }

  /** The drama was opened: its New mark goes, on every phone. */
  @Put(":id/opened")
  async opened(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    if (!session) return;
    const values = [session.accountId, id];
    const { rowCount } = await withActor(db(), session.ctx, (c) => c.query(OPENED, values));
    reply(res, rowCount === 1 ? { on: true } : null);
  }
}
