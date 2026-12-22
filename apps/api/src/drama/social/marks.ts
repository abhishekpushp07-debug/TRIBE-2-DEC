// VD-508, VD-510, VD-511: likes, saves and follows. One statement per change under the natural key, no command
// runner: the last request wins and a repeat changes nothing.
import { Controller, Delete, Get, Param, Put, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { AlertChoice } from "@tribe/validators";
import { db, withActor } from "../../db";
import { sendProblem } from "../../problem";
import { caller, idList, sentBody, written } from "./input";

type Mark = "like" | "save" | "follow";
const isMark = (value: unknown): value is Mark =>
  value === "like" || value === "save" || value === "follow";
interface Change {
  target: string;
  mark: Mark;
}

// A new save goes to the top of my list (0031). A second tap on a follow keeps the bell as it was.
const PUT = `insert into app.marks as m (account_id, target_id, kind, alerts)
  select $1, $2, $3::text, case when $3 = 'follow' then coalesce($4, 'all') end
  on conflict (account_id, target_id, kind) do update set alerts = coalesce($4, m.alerts)
    where m.alerts is distinct from coalesce($4, m.alerts)`;
const REMOVE = "delete from app.marks where account_id = $1 and target_id = $2 and kind = $3";

/** The body of a follow may carry the bell: {"alerts": "all" | "some" | "none"}. */
async function answerPut(req: Request, res: Response, change: Change): Promise<void> {
  const session = caller(res, change.target);
  const sent = session && sentBody(res, AlertChoice, req.body);
  if (!sent) return;
  const alerts = change.mark === "follow" ? sent.alerts : undefined;
  const values = [session.accountId, change.target, change.mark, alerts];
  const done = await written(res, () => withActor(db(), session.ctx, (c) => c.query(PUT, values)));
  if (done) res.status(200).json({ on: true });
}
async function answerRemove(res: Response, change: Change): Promise<void> {
  const session = caller(res, change.target);
  if (!session) return;
  const values = [session.accountId, change.target, change.mark];
  const done = await written(res, () =>
    withActor(db(), session.ctx, (c) => c.query(REMOVE, values)),
  );
  if (done) res.status(200).json({ on: false });
}

const MINE = `select t.id, coalesce(bool_or(m.kind = 'like'), false) as "like",
    coalesce(bool_or(m.kind = 'save'), false) as save,
    coalesce(bool_or(m.kind = 'follow'), false) as follow, max(m.alerts) as alerts
  from unnest($2::uuid[]) with ordinality t(id, place)
  left join app.marks m on m.account_id = $1 and m.target_id = t.id
  group by t.id, t.place order by t.place`;

@Controller("api/v1/me")
export class MarksController {
  @Put("dramas/:id/:mark")
  async put(@Req() req: Request, @Res() res: Response): Promise<void> {
    const { id, mark } = req.params;
    if (isMark(mark)) await answerPut(req, res, { target: String(id), mark });
    else sendProblem(res, "NOT_FOUND");
  }
  @Delete("dramas/:id/:mark")
  async remove(@Req() req: Request, @Res() res: Response): Promise<void> {
    const { id, mark } = req.params;
    if (isMark(mark)) await answerRemove(res, { target: String(id), mark });
    else sendProblem(res, "NOT_FOUND");
  }
  @Put("channels/:id/follow")
  async follow(@Req() req: Request, @Res() res: Response): Promise<void> {
    await answerPut(req, res, { target: String(req.params.id), mark: "follow" });
  }
  @Delete("channels/:id/follow")
  async unfollow(@Param("id") id: string, @Res() res: Response): Promise<void> {
    await answerRemove(res, { target: id, mark: "follow" });
  }
  @Put(["episodes/:id/like", "comments/:id/like"])
  async like(@Req() req: Request, @Res() res: Response): Promise<void> {
    await answerPut(req, res, { target: String(req.params.id), mark: "like" });
  }
  @Delete(["episodes/:id/like", "comments/:id/like"])
  async unlike(@Param("id") id: string, @Res() res: Response): Promise<void> {
    await answerRemove(res, { target: id, mark: "like" });
  }

  @Get("reactions")
  async reactions(@Query("ids") wanted: string, @Res() res: Response): Promise<void> {
    const session = caller(res);
    if (!session) return;
    const ids = idList(wanted, 50);
    if (ids === null) {
      sendProblem(res, "VALIDATION_FAILED");
      return;
    }
    const mine = await withActor(db(), session.ctx, (c) => c.query(MINE, [session.accountId, ids]));
    res.status(200).json({ items: mine.rows });
  }
}
