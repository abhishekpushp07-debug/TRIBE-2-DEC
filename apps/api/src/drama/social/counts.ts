// VD-509: the public counts of up to 50 cards in one small answer of their own, so a new like never rebuilds a page. One
// statement reads the numbers together with their times: `as_of` for those of rows, `views_as_of` for views, which wait for the
// rollup. What nobody may see is left out, and a channel has no views or comments of its own.
import { Controller, Get, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { db } from "../../db";
import { sendProblem } from "../../problem";
import { Page, publicJson } from "../edge";
import { idList } from "./input";
import { numberOf, type PublicNumber } from "./numbers";

const stated = (name: PublicNumber) => `'${name}', ${numberOf("v.id", name)}`;
const watched = (name: PublicNumber) =>
  `'${name}', case when c.id is null then ${numberOf("v.id", name)} end`;
const passed = (name: "fold" | "views") =>
  `(select passed_at from app.count_passes where name = '${name}')`;
const COUNTS = `select coalesce(json_agg(json_build_object('id', v.id, ${watched("views")}, ${stated("likes")}, ${stated("saves")},
      ${stated("follows")}, ${stated("shares")}, ${watched("comments")}) order by v.place), '[]') as items,
    ${passed("fold")} as as_of, ${passed("views")} as views_as_of
  from unnest($1::uuid[]) with ordinality v(id, place) left join app.channels c on c.id = v.id and c.state = 'active'
  where c.id is not null
    or exists (select from app.dramas d where d.id = v.id and d.state = 'published' and not d.held)
    or exists (select from app.episodes e join app.dramas d on d.id = e.drama_id
      where e.id = v.id and e.state = 'published' and not e.held and d.state = 'published' and not d.held)`;

@Controller("api/v1/public/counts")
export class CountsController {
  @Get()
  async counts(
    @Query("ids") wanted: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const ids = idList(wanted, 50);
    if (ids === null) {
      sendProblem(res, "VALIDATION_FAILED");
      return;
    }
    await publicJson(req, res, `counts:${ids.join(",")}`, "counts", async () => {
      const { rows } = await db().query<object>(COUNTS, [ids]);
      return new Page(rows[0] ?? {}, { about: ids });
    });
  }
}
