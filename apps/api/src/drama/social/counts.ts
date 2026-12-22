// VD-509: public counts from the folded table. They run a few seconds late and say so in `as_of`.
import { Controller, Get, Param, Res } from "@nestjs/common";
import type { Response } from "express";
import { db } from "../../db";
import { isId } from "../shared";
import { type EdgeRule, publicJson } from "./edge";

const RULE: EdgeRule = { phone: 5, edge: 10 };
interface Counts {
  likes: number;
  saves: number;
  follows: number;
  shares: number;
  as_of: Date | null;
}

const sql = (visible: string) => `select
    coalesce(sum(t.n) filter (where t.metric = 'likes'), 0)::float8 as likes, coalesce(sum(t.n) filter (where t.metric = 'saves'), 0)::float8 as saves,
    coalesce(sum(t.n) filter (where t.metric = 'follows'), 0)::float8 as follows, coalesce(sum(t.n) filter (where t.metric = 'shares'), 0)::float8 as shares,
    (select passed_at from app.count_passes where name = 'fold') as as_of
  from ${visible} left join app.target_counts t on t.target_id = v.id group by v.id`;
const DRAMA = sql(
  "(select id from app.dramas where id = $1 and state = 'published' and not held) v",
);
const CHANNEL = sql("(select id from app.channels where id = $1 and state = 'active') v");

async function load(statement: string, id: string): Promise<Counts | null> {
  if (!isId(id)) return null;
  const { rows } = await db().query<Counts>(statement, [id]);
  return rows[0] ?? null;
}

@Controller("api/v1/public")
export class CountsController {
  @Get("dramas/:id/counts")
  drama(@Param("id") id: string, @Res() res: Response): Promise<void> {
    return publicJson(res, RULE, () => load(DRAMA, id));
  }
  @Get("channels/:id/counts")
  channel(@Param("id") id: string, @Res() res: Response): Promise<void> {
    return publicJson(res, RULE, () => load(CHANNEL, id));
  }
}
