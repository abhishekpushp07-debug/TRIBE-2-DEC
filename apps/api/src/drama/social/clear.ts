// VD-512.04, VD-512.07: what is finished, or what went away, leaves my list in one call, and an Undo brings it back to its old
// places. The phone offers the Undo for 10 seconds; here it works for 30, so a slow network does not take it away.
import { Body, Controller, Post, Res } from "@nestjs/common";
import type { Response } from "express";
import type { PoolClient } from "pg";
import { ClearInput } from "@tribe/validators";
import { asMember } from "../feed/member";
import { caller, reply, sentBody } from "./input";
import { lockPlaces } from "./lists";

/** A drama is finished when every episode that is out is (VD-504.08). */
const WHAT = {
  finished: `m.target_id in (select e.drama_id from app.viewer_places w join app.episodes e on e.id = w.episode_id and e.state = 'published' and not e.held
    where w.viewer_id = $1 and w.finished group by e.drama_id
    having count(*) = (select count(*) from app.episodes o where o.drama_id = e.drama_id and o.state = 'published' and not o.held))`,
  gone: "not exists (select from app.dramas d where d.id = m.target_id and d.state = 'published' and not d.held)",
} as const;
/** What an earlier call took out is forgotten only when this one takes something. */
const clear = (
  what: string,
) => `with leaving as (select m.target_id from app.marks m where m.account_id = $1 and m.kind = 'save' and ${what}),
    older as (delete from app.marks where account_id = $1 and kind = 'cleared' and exists (select from leaving))
  update app.marks set kind = 'cleared', cleared_at = now() where account_id = $1 and kind = 'save' and target_id in (select target_id from leaving)`;
const HELD = "account_id = $1 and kind = 'cleared' and cleared_at > now() - interval '30 seconds'";
const WAITING = `select count(*)::int as n from app.marks where ${HELD}`;
const UNDO = `update app.marks set kind = 'save', cleared_at = null where ${HELD}`;

@Controller("api/v1/me/list")
export class ClearController {
  /** A repeated call answers the same: how many an Undo brings back. */
  @Post("clear")
  async clear(@Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res);
    const sent = session && sentBody(res, ClearInput, body);
    if (!sent) return;
    const undo = await asMember(session, async (c: PoolClient) => {
      await lockPlaces(c, session.accountId);
      await c.query(clear(WHAT[sent.what]), [session.accountId]);
      return (await c.query<{ n: number }>(WAITING, [session.accountId])).rows[0]?.n;
    });
    reply(res, { undo });
  }

  @Post("undo")
  async undo(@Res() res: Response): Promise<void> {
    const session = caller(res);
    if (!session) return;
    const back = await asMember(session, async (c: PoolClient) => {
      await lockPlaces(c, session.accountId);
      return (await c.query(UNDO, [session.accountId])).rowCount;
    });
    reply(res, { back });
  }
}
