// VD-609.08 (plan 07): what the end card of a drama did in the last 28 days: how often it was seen, how often it was tapped, and
// which plays came of it. The rollup counts all three from the same records, so they fit together.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { studioDb, withActor } from "../../db";
import { Refused, pathId, signed } from "../catalogue/reply";
import { mayStudio } from "./rights";

const DAYS = "day > (now() at time zone 'Asia/Kolkata')::date - 28";
const NUMBERS = `
select coalesce(sum(n) filter (where kind = 'card_seen'), 0)::int as shown, coalesce(sum(n) filter (where kind = 'card_tapped'), 0)::int as tapped,
  (select coalesce(sum(plays), 0)::int from app.next_plays where drama_id = $1 and ${DAYS}) as plays,
  (select coalesce(json_agg(x), '[]') from (select d.id, d.title, sum(p.plays)::int as plays from app.next_plays p join app.dramas d on d.id = p.next_id
     where p.drama_id = $1 and ${DAYS} group by d.id order by 3 desc, 1 limit 10) x) as next
from app.day_counts where drama_id = $1 and kind in ('card_seen', 'card_tapped') and ${DAYS}`;

async function numbers(c: PoolClient, drama: string): Promise<object | undefined> {
  const found = await c.query<{ channel_id: string }>(
    "select channel_id from app.dramas where id = $1",
    [drama],
  );
  const channel = found.rows[0]?.channel_id;
  if (channel === undefined || !(await mayStudio(c, channel, "numbers")))
    throw new Refused("NOT_FOUND");
  return (await c.query<object>(NUMBERS, [drama])).rows[0];
}

@Controller("api/v1/studio/dramas/:id/end-card")
export class EndCardController {
  @Get()
  read(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const drama = pathId(req);
      res.json(await withActor(studioDb(), me.ctx, (c) => numbers(c, drama)));
    });
  }
}
