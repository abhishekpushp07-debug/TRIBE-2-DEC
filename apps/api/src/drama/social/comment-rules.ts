// VD-516.06: what a creator chose for the comments on all of their dramas.
import { Body, Controller, Get, Put, Res } from "@nestjs/common";
import type { Response } from "express";
import { LevelInput } from "@tribe/validators";
import { db, withActor } from "../../db";
import { caller, reply, sentBody } from "./input";

const RULES = `select coalesce((select level from app.comment_levels where owner_id = $1), 'basic') as level`;
const CHOOSE = `insert into app.comment_levels (owner_id, level) values ($1, $2)
  on conflict (owner_id) do update set level = excluded.level`;

@Controller("api/v1/creator")
export class CommentRulesController {
  @Get("comment-rules")
  async rules(@Res() res: Response): Promise<void> {
    const session = caller(res);
    if (!session) return;
    const { rows } = await withActor(db(), session.ctx, (c) =>
      c.query<{ level: string }>(RULES, [session.accountId]),
    );
    reply(res, rows[0]);
  }

  @Put("comment-level")
  async choose(@Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res);
    const sent = session && sentBody(res, LevelInput, body);
    if (!sent) return;
    await withActor(db(), session.ctx, (c) => c.query(CHOOSE, [session.accountId, sent.level]));
    reply(res, sent);
  }
}
