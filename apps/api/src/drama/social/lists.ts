// VD-512: my list is the saves, in the order the viewer gave them. A drama that went away stays as a removable "gone" row
// and carries no title: every read asks for the drama's present state.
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
    `select s.${drama} as drama_id, d.id is null as gone, d.title, d.language, d.completed,
        ch.id as channel_id, ch.name as channel, s.position::text as place
      from (select * from ${table} where ${rows}) s
      left join app.dramas d on d.id = s.${drama} and d.state = 'published' and not d.held
      left join app.channels ch on ch.id = d.channel_id and ch.state = 'active'
      where ($2::numeric is null or (s.position, s.${drama}) > ($2, $3::uuid)) and (d.id is not null or not $4)
      order by s.position, s.${drama} limit ${String(PAGE)}`,
    [read.key, ...read.after, read.present],
  );
  return paged(page.rows, PAGE, (card) => card.drama_id);
}

/** Puts one drama right behind another, or on top. False when either is not in the list. */
export async function placeOn(
  c: PoolClient,
  { table, rows, drama }: Shelf,
  move: { key: string; drama: string; after: string | null },
): Promise<boolean> {
  const others = `from ${table} where ${rows} and ${drama} <> $2`;
  const moved = await c.query(
    `with before as (select position as p ${others} and ${drama} = $3::uuid),
        gap as (select (select p from before) as p,
          (select min(position) ${others} and position > coalesce((select p from before), '-infinity')) as n)
      update ${table} set position = (select coalesce((p + n) * 0.5, p + 0.001, n - 0.001, 0) from gap)
      where ${rows} and ${drama} = $2 and ($3::uuid is null or exists (select from before))`,
    [move.key, move.drama, move.after],
  );
  return moved.rowCount === 1;
}

@Controller("api/v1/me/list")
export class ListController {
  @Get()
  async read(@Query("after") after: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res);
    if (!session) return;
    const read = { key: session.accountId, after: cursor(after), present: false };
    reply(res, await withActor(db(), session.ctx, (c) => shelfPage(c, SAVES, read)));
  }

  @Put(":id/place")
  async place(@Param("id") id: string, @Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    const sent = session && sentBody(res, PlaceInput, body);
    if (!sent) return;
    const move = { key: session.accountId, drama: id, after: sent.after };
    const done = await withActor(db(), session.ctx, (c) => placeOn(c, SAVES, move));
    reply(res, done ? { on: true } : null);
  }
}
