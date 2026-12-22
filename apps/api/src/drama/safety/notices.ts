// What the creator hears and may do about it (VD-706 to VD-708): notices, one appeal, and their own record.
import { Controller, Get, Param, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { AppealInput } from "@tribe/validators";
import { idAndBody, idParam } from "./kit";
import { linesOf, noticesOf } from "./notice-rows";
import { asMember, oneRow } from "./staff";

const STANDING = `select l.per_day as "uploadsPerDay", l.paused_until as "pausedUntil", coalesce((select jsonb_agg(jsonb_build_object(
      'level', s.level, 'rule', app.quiet(s.rule), 'createdAt', s.created_at, 'endsAt', s.ends_at, 'pausedUntil', s.paused_until) order by s.created_at desc)
    from app.strikes s where s.account_id = app.me() and s.voided_at is null and s.ends_at > now()), '[]') as strikes
  from app.upload_limit() l`;

@Controller("api/v1/me")
export class NoticesController {
  @Get("notices") async list(@Res() res: Response): Promise<void> {
    await asMember(res, async (c) => ({ items: await noticesOf(c, null) }));
  }

  @Get("notices/:id") async one(@Param("id") id: string, @Res() res: Response): Promise<void> {
    if (!idParam(id, res)) return;
    await asMember(res, async (c) => {
      const [notice] = await noticesOf(c, id);
      return notice === undefined ? null : { ...notice, lines: await linesOf(c, id) };
    });
  }

  @Post("notices/:id/appeal") async appeal(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const given = idAndBody(AppealInput, req, res);
    if (given === null) return;
    const { text, line = null } = given.input;
    const sql = "select id, lines from app.appeal_lines($1, $2, $3)";
    await asMember(res, oneRow(sql, [given.id, text, line]), 201);
  }

  @Get("standing") async standing(@Res() res: Response): Promise<void> {
    await asMember(res, oneRow(STANDING, []));
  }
}
