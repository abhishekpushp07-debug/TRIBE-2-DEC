// VD-508, VD-510, VD-511: likes, dislikes, saves and follows. One statement per change under the natural key, no command
// runner: the last request wins and a repeat changes nothing.
import { Controller, Delete, Get, Param, Put, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { AlertChoice, validate } from "@tribe/validators";
import { db, withActor } from "../../db";
import { sendProblem } from "../../problem";
import type { Session } from "../../session";
import { isId, signedIn } from "../shared";
import { idList, notAllowed } from "./input";

const MARKS = {
  like: { kind: "opinion", liked: true },
  dislike: { kind: "opinion", liked: false },
  save: { kind: "save", liked: null },
  follow: { kind: "follow", liked: null },
} as const;
type Mark = keyof typeof MARKS;
const isMark = (value: unknown): value is Mark =>
  typeof value === "string" && Object.hasOwn(MARKS, value);
interface Change {
  target: string;
  mark: Mark;
  alerts?: string | undefined;
}

// A new save goes to the top of my list. A second tap on a follow keeps the bell as it was.
const PUT = `insert into app.marks as m (account_id, target_id, kind, liked, position, alerts)
  select $1, $2, $3::text, $4, case when $3 = 'save' then -extract(epoch from clock_timestamp()) end,
    case when $3 = 'follow' then coalesce($5, 'all') end
  on conflict (account_id, target_id, kind) do update set liked = excluded.liked, alerts = coalesce($5, m.alerts)
    where (m.liked, m.alerts) is distinct from (excluded.liked, coalesce($5, m.alerts))`;
const REMOVE = `delete from app.marks
  where account_id = $1 and target_id = $2 and kind = $3 and liked is not distinct from $4`;

async function put(session: Session, change: Change): Promise<boolean> {
  const { kind, liked } = MARKS[change.mark];
  const alerts = kind === "follow" ? change.alerts : undefined;
  const values = [session.accountId, change.target, kind, liked, alerts];
  try {
    await withActor(db(), session.ctx, (c) => c.query(PUT, values));
    return true;
  } catch (error) {
    if (notAllowed(error)) return false;
    throw error;
  }
}
async function remove(session: Session, change: Change): Promise<void> {
  const { kind, liked } = MARKS[change.mark];
  const values = [session.accountId, change.target, kind, liked];
  await withActor(db(), session.ctx, (c) => c.query(REMOVE, values));
}

/** The body of a follow may carry the bell: {"alerts": "all" | "some" | "none"}. */
async function answerPut(req: Request, res: Response, change: Change): Promise<void> {
  const session = signedIn(res);
  if (!session) return;
  const sent = validate(AlertChoice, req.body ?? {});
  if (!sent.ok) {
    sendProblem(res, "VALIDATION_FAILED", { issues: sent.issues });
    return;
  }
  const done =
    isId(change.target) && (await put(session, { ...change, alerts: sent.value.alerts }));
  if (done) res.status(200).json({ on: true });
  else sendProblem(res, "NOT_FOUND");
}
async function answerRemove(res: Response, change: Change): Promise<void> {
  const session = signedIn(res);
  if (!session) return;
  if (!isId(change.target)) {
    sendProblem(res, "NOT_FOUND");
    return;
  }
  await remove(session, change);
  res.status(200).json({ on: false });
}

const MINE = `select t.id as drama_id, coalesce(bool_or(m.liked), false) as "like",
    coalesce(bool_or(not m.liked), false) as dislike, coalesce(bool_or(m.kind = 'save'), false) as save,
    coalesce(bool_or(m.kind = 'follow'), false) as follow, max(m.alerts) as alerts
  from unnest($2::uuid[]) with ordinality t(id, place)
  left join app.marks m on m.account_id = $1 and m.target_id = t.id
  group by t.id, t.place order by t.place`;

// In the order of the key, so a page stays right while follows come and go. A target that went away has no name.
const FOLLOWS = `select m.target_id as id, case when d.id is not null then 'drama' when c.id is not null then 'channel' end as kind,
    coalesce(d.title, c.name) as name, m.alerts, d.id is null and c.id is null as gone
  from app.marks m
  left join app.dramas d on d.id = m.target_id and d.state = 'published' and not d.held
  left join app.channels c on c.id = m.target_id and c.state = 'active'
  where m.account_id = $1 and m.kind = 'follow' and ($2::uuid is null or m.target_id < $2)
  order by m.target_id desc limit 50`;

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

  @Get("reactions")
  async reactions(@Query("dramas") dramas: string, @Res() res: Response): Promise<void> {
    const session = signedIn(res);
    if (!session) return;
    const ids = idList(dramas, 50);
    if (ids === null) {
      sendProblem(res, "VALIDATION_FAILED");
      return;
    }
    const mine = await withActor(db(), session.ctx, (c) => c.query(MINE, [session.accountId, ids]));
    res.status(200).json({ items: mine.rows });
  }

  @Get("follows")
  async follows(@Query("after") after: unknown, @Res() res: Response): Promise<void> {
    const session = signedIn(res);
    if (!session) return;
    const values = [session.accountId, isId(after) ? after : null];
    const { rows } = await withActor(db(), session.ctx, (c) =>
      c.query<{ id: string }>(FOLLOWS, values),
    );
    res.status(200).json({ items: rows, next: rows.length === 50 ? rows.at(-1)?.id : null });
  }
}
