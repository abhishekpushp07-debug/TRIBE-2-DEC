// VD-512: my list is the saves, in the order the viewer gave them. A drama that went away stays as a removable row with one
// fixed reason and no title: every read asks for the drama's present state.
import { Body, Controller, Get, Param, Put, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import type { PoolClient } from "pg";
import { PlaceInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { caller, type Cursor, cursor, type Page, paged, reply, sentBody } from "./input";

/** A list of dramas in a table: the rows of one list, given its key as $1, and the column naming the drama. */
interface Shelf {
  table: string;
  rows: string;
  drama: string;
}
const SAVES: Shelf = {
  table: "app.marks",
  rows: "account_id = $1 and kind = 'save'",
  drama: "target_id",
};
export const ITEMS: Shelf = {
  table: "app.playlist_items",
  rows: "playlist_id = $1",
  drama: "drama_id",
};
export const PAGE = 50;
interface Card {
  drama_id: string;
  place: string;
}

/** One page in the list's order; `present` leaves out what is gone. */
export async function shelfPage(
  c: PoolClient,
  { table, rows, drama }: Shelf,
  read: { key: string; after: Cursor; present: boolean },
): Promise<Page<Card>> {
  const page = await c.query<Card>(
    `select s.${drama} as drama_id, case when d.id is null then coalesce(app.gone_reason(s.${drama}), 'withdrawn') end as gone, d.title, d.language,
        case when d.id is not null then (select k.word = 'complete' from app.drama_mark(d) k) end as completed,
        ch.id as channel_id, ch.name as channel, s.position::text as place
      from (select * from ${table} where ${rows}) s
      left join app.dramas d on d.id = s.${drama} and d.state = 'published' and not d.held
      left join app.channels ch on ch.id = d.channel_id and ch.state = 'active'
      where ($2::numeric is null or (s.position, s.${drama}) > ($2::bigint, $3::uuid)) and (d.id is not null or not $4)
      order by s.position, s.${drama} limit ${String(PAGE)}`,
    [read.key, ...read.after, read.present],
  );
  return paged(page.rows, PAGE, (card) => card.drama_id);
}

/** Places stand this far apart, so some 30 moves fit into one gap before the list is numbered anew. */
const STEP = "4294967296";
const move = ({ table, rows, drama }: Shelf) => {
  const others = `from ${table} where ${rows} and ${drama} <> $2`;
  return `with before as (select position as p ${others} and ${drama} = $3::uuid),
      gap as (select (select p from before) as p,
        (select min(position) ${others} and ($3::uuid is null or position > (select p from before))) as n),
      spot as (select case when p is null and n is null then 0 when n is null then p + ${STEP} when p is null then n - ${STEP}
        when n - p > 1 then p + (n - p) / 2 end as place from gap where $3::uuid is null or p is not null),
      moved as (update ${table} set position = spot.place from spot
        where ${rows} and ${drama} = $2 and spot.place is not null returning 1)
    select exists (select from moved) as done, exists (select from spot where place is null) as tight`;
};
const renumber = ({ table, rows, drama }: Shelf) => `update ${table} t set position = x.place
  from (select ${drama} as id, row_number() over (order by position, ${drama}) * ${STEP} as place from ${table} where ${rows}) x
  where ${rows} and t.${drama} = x.id`;

/** Puts one drama right behind another, or on top. False when either is not in the list. */
export async function placeOn(
  c: PoolClient,
  shelf: Shelf,
  to: { key: string; drama: string; after: string | null },
): Promise<boolean> {
  const once = async () => {
    const values = [to.key, to.drama, to.after];
    const { rows } = await c.query<{ done: boolean; tight: boolean }>(move(shelf), values);
    return rows[0];
  };
  // The lock of 0031: one list, one move at a time.
  await c.query("select pg_advisory_xact_lock(hashtextextended($1::text, 31))", [to.key]);
  const first = await once();
  if (first?.tight !== true) return first?.done === true;
  await c.query(renumber(shelf), [to.key]);
  const second = await once();
  return second?.done === true;
}

@Controller("api/v1/me/list")
export class ListController {
  @Get()
  async read(@Query("after") after: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res);
    if (!session) return;
    const read = { key: session.accountId, after: cursor(after, "place"), present: false };
    reply(res, await withActor(db(), session.ctx, (c) => shelfPage(c, SAVES, read)));
  }

  @Put(":id/place")
  async place(@Param("id") id: string, @Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    const sent = session && sentBody(res, PlaceInput, body);
    if (!sent) return;
    const to = { key: session.accountId, drama: id, after: sent.after };
    const done = await withActor(db(), session.ctx, (c) => placeOn(c, SAVES, to));
    reply(res, done ? { on: true } : null);
  }
}
