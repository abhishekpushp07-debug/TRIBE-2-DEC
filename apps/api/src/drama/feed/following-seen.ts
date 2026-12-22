// VD-810.06 (plan 07): how much of the following feed is new since its viewer last looked at it, for the dot on the tab. The
// newest mark of any phone counts, so an older one that comes late brings nothing back.
import { Controller, Get, Put, Req, Res } from "@nestjs/common";
import { FollowingSeenInput } from "@tribe/validators";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import type { Session } from "../../session";
import { input, signed } from "../catalogue/reply";
import { asMember } from "./member";

/**
 * One card is what a drama released together: ten minutes without another episode end it. Only what came after the follow
 * counts, and nothing older than a month, of a creator I blocked, or that I may not see.
 */
const NEW = `with follows as (select target_id, created_at from app.marks where account_id = $1 and kind = 'follow'),
  mine as (select id, min(since) as since from (
      select d.id, d.owner_id, f.created_at as since from follows f join app.dramas d on d.id = f.target_id
      union all select d.id, d.owner_id, f.created_at from follows f join app.dramas d on d.channel_id = f.target_id) d
    where not exists (select from app.blocks b where b.owner_id = $1 and b.account_id = d.owner_id) group by id),
  seen as (select following_at from app.inbox_seen where account_id = $1),
  releases as (select r.released_at - lag(r.released_at) over (partition by r.drama_id order by r.released_at) as gap
    from mine m join app.releases r on r.drama_id = m.id
      and r.released_at > greatest(m.since, now() - interval '30 days', (select following_at from seen))
    where exists (select from app.episodes e where e.id = r.episode_id and e.state = 'published' and not e.held))
  select (select following_at from seen) as seen_at,
    (select count(*)::int from releases where gap is null or gap > interval '10 minutes') as new`;
const SEEN = `insert into app.inbox_seen as s (account_id, seen_at, following_at) values ($1, '-infinity', least($2::timestamptz, now()))
  on conflict (account_id) do update set following_at = excluded.following_at
  where excluded.following_at > coalesce(s.following_at, '-infinity')`;

async function fresh(c: PoolClient, { accountId }: Session): Promise<object | undefined> {
  const { rows } = await c.query<{ new: number }>(NEW, [accountId]);
  return rows[0];
}

@Controller("api/v1/me/following/seen")
export class FollowingSeenController {
  @Get()
  async read(@Res() res: Response): Promise<void> {
    await signed(res, async (me) => {
      res.status(200).json(await asMember(me, (c) => fresh(c, me)));
    });
  }

  @Put()
  async see(@Req() req: Request, @Res() res: Response): Promise<void> {
    await signed(res, async (me) => {
      const { seen_at } = input(FollowingSeenInput, req);
      const now = await asMember(me, async (c) => {
        await c.query(SEEN, [me.accountId, seen_at]);
        return fresh(c, me);
      });
      res.status(200).json(now);
    });
  }
}
