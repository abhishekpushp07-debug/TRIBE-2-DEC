// VD-510.06: the episodes I like, the newest like on top, for me alone. One that went away stays as a card that says why and
// never what it was.
import { Controller, Get, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { db, withActor } from "../../db";
import { sendProblem } from "../../problem";
import { caller, pageEnd, paged, reply } from "./input";

const PAGE = 50;
/** SQL for the reason (a word of GONE_REASONS) why a thing, or the drama around it, can no longer be seen. */
export const whyGone = (id: string, drama: string): string =>
  `coalesce(app.gone_reason(${drama}), (select case x.reason when 'creator' then 'withdrawn' else x.reason end
    from app.departures x where x.id = ${id}), 'unavailable')`;

const LIKES = `select p.id, p.drama_id, case when d.id is not null then e.number end as number, d.title,
    case when d.id is null then ${whyGone("p.id", "p.drama_id")} end as gone, extract(epoch from p.liked_at)::text as place
  from app.liked_episodes(to_timestamp($1::float8), $2, ${String(PAGE)}) p
    left join app.episodes e on e.id = p.id and e.state = 'published' and not e.held
    left join app.dramas d on d.id = e.drama_id and d.state = 'published' and not d.held
  order by p.liked_at desc, p.id desc`;

@Controller("api/v1/me/likes")
export class LikesController {
  @Get()
  async read(@Query("after") after: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res);
    if (!session) return;
    const end = pageEnd(after, "time");
    if (end === null) {
      sendProblem(res, "VALIDATION_FAILED");
      return;
    }
    const { rows } = await withActor(db(), session.ctx, (c) =>
      c.query<{ id: string; place: string }>(LIKES, end),
    );
    reply(
      res,
      paged(rows, PAGE, (card) => card.id),
    );
  }
}
