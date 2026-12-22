// VD-509: the public counts of up to 50 cards in one small answer of their own, so a new like never rebuilds a page. They
// come from the folded table, a few seconds late, and say so in `as_of`. What nobody may see is left out.
import { Controller, Get, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { db } from "../../db";
import { sendProblem } from "../../problem";
import { type EdgeRule, publicJson } from "./edge";
import { idList } from "./input";

const RULE: EdgeRule = { phone: 5, edge: 10 };
const metric = (name: string) =>
  `coalesce(sum(t.n) filter (where t.metric = '${name}'), 0)::float8 as ${name}`;
const COUNTS = `select v.id, ${["likes", "saves", "follows", "shares", "comments"].map(metric).join(", ")}
  from unnest($1::uuid[]) with ordinality v(id, place) left join app.target_counts t on t.target_id = v.id
  where exists (select from app.dramas d where d.id = v.id and d.state = 'published' and not d.held)
    or exists (select from app.channels c where c.id = v.id and c.state = 'active')
    or exists (select from app.episodes e join app.dramas d on d.id = e.drama_id
      where e.id = v.id and e.state = 'published' and not e.held and d.state = 'published' and not d.held)
  group by v.id, v.place order by v.place`;
const AS_OF = "select passed_at from app.count_passes where name = 'fold'";

@Controller("api/v1/public/counts")
export class CountsController {
  @Get()
  async counts(@Query("ids") wanted: string, @Res() res: Response): Promise<void> {
    const ids = idList(wanted, 50);
    if (ids === null) {
      sendProblem(res, "VALIDATION_FAILED");
      return;
    }
    await publicJson(res, RULE, async () => {
      const pass = await db().query<{ passed_at: Date }>(AS_OF);
      const counts = await db().query(COUNTS, [ids]);
      return { items: counts.rows, as_of: pass.rows[0]?.passed_at ?? null };
    });
  }
}
