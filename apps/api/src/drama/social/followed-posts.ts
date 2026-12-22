// VD-523: posts of the channels I follow. Following shows them all, whatever the bell says; the inbox has one line for each post
// of a channel whose bell is on All. Both are read from the posts themselves, so no post writes a row for each follower.
import { Controller, Get, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { db, withActor } from "../../db";
import { pageEnd, caller, paged, reply } from "./input";
import { FRESH } from "./mine";
import { face, FACE, type Face, SHOWN, UNTIL } from "./post-face";

const PAGE = 20;
const RECENT = "now() - interval '30 days'";
/** My channels, without those of people I blocked. */
const MINE = `app.marks m join app.channels c on c.id = m.target_id and m.account_id = $1 and m.kind = 'follow'
    and not exists (select from app.blocks b where b.owner_id = $1 and b.account_id = c.owner_id)`;
const CHANNEL = "jsonb_build_object('id', c.id, 'name', c.name) as channel";
const NEWEST = "order by p.publish_at desc, p.id desc";
const FOLLOWED = `select ${FACE}, p.channel, ${FRESH("p.publish_at")} as new from (
    select p.*, ${CHANNEL} from ${MINE} cross join lateral (
      select * from app.posts p where p.channel_id = c.id and p.publish_at > ${RECENT} and ${SHOWN} and ${UNTIL(PAGE)}) p
    ${NEWEST} limit ${String(PAGE)}) p
  left join app.dramas d on d.id = p.drama_id and d.state = 'published' and not d.held ${NEWEST}`;
/** The newest 50 since I follow; the text is cut to what a line shows. */
export const LINES = `select p.id, ${CHANNEL}, left(p.body, 140) as text, p.publish_at, ${FRESH("p.publish_at")} as new
  from ${MINE} and m.alerts = 'all' cross join lateral (
    select p.id, p.body, p.publish_at from app.posts p
    where p.channel_id = c.id and p.publish_at > greatest(m.created_at, ${RECENT}) and ${SHOWN} ${NEWEST} limit 10) p
  ${NEWEST} limit 50`;

@Controller("api/v1/me")
export class FollowedPostsController {
  @Get("following/posts")
  async posts(@Query("after") key: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res);
    const from = session && pageEnd(res, key, "time");
    if (!from) return;
    const values = [session.accountId, ...from];
    const { rows } = await withActor(db(), session.ctx, (c) => c.query<Face>(FOLLOWED, values));
    reply(
      res,
      paged(rows.map(face), PAGE, (post) => post.id),
    );
  }
}
