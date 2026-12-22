// VD-523: one vote a person, changed until the poll closes. The totals come only to who voted, to the poll's creator and,
// once it closed, to everyone (app.poll_votes, 0034).
import { Body, Controller, Get, Param, Put, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { VoteInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { sendProblem } from "../../problem";
import { caller, idList, reply, sentBody, written } from "./input";
import { percent } from "./percent";

const VOTE = `insert into app.votes (target_id, account_id, choice) values ($1, $2, $3)
  on conflict (target_id, account_id) do update set choice = excluded.choice where votes.choice <> excluded.choice`;
const MINE = `select p.id, v.choice, app.poll_votes(p.id)::int[] as votes from unnest($2::uuid[]) with ordinality x(id, place)
  join app.posts p on p.id = x.id and p.state = 'shown' and p.choices is not null
  left join app.votes v on v.target_id = p.id and v.account_id = $1 order by x.place`;

@Controller("api/v1/me/polls")
export class PollsController {
  @Get()
  async mine(@Query("ids") wanted: string, @Res() res: Response): Promise<void> {
    const session = caller(res);
    if (!session) return;
    const ids = idList(wanted, 20);
    if (ids === null) {
      sendProblem(res, "VALIDATION_FAILED");
      return;
    }
    const values = [session.accountId, ids];
    const { rows } = await withActor(db(), session.ctx, (c) =>
      c.query<{ votes: number[] | null }>(MINE, values),
    );
    reply(res, { items: rows.map((poll) => ({ ...poll, percent: percent(poll.votes) })) });
  }

  @Put(":id")
  async vote(@Param("id") id: string, @Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res, id);
    const sent = session && sentBody(res, VoteInput, body);
    if (!sent) return;
    const values = [id, session.accountId, sent.choice];
    const done = await written(res, () =>
      withActor(db(), session.ctx, (c) => c.query(VOTE, values)),
    );
    if (done) reply(res, { choice: sent.choice });
  }
}
