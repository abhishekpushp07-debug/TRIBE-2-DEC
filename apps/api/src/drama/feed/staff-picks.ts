// VD-412 (plan 07): the shelf the house picks for a language. An editor saves it as a whole, from the revision he read.
import { Controller, Get, Param, Put, Req, Res } from "@nestjs/common";
import { PicksInput, PicksLanguage } from "@tribe/validators";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { Refused, expected, input, signed } from "../catalogue/reply";
import { asMember } from "./member";

const MAY = "select app.edits_picks() as may";
const READ = `select coalesce((select revision from app.pick_shelves where language = $1), 0) as revision,
  (select coalesce(json_agg(json_build_object('drama_id', drama_id, 'starts_at', starts_at, 'ends_at', ends_at) order by place), '[]')
    from app.picks where language = $1) as picks`;
/** What may not stand on the shelf of language $1, and why. */
const BAD = `select 'picks.' || (n - 1) as path, code from unnest($2::uuid[]) with ordinality pick (id, n)
  left join app.dramas d on d.id = pick.id and d.state = 'published' and not d.held
  cross join lateral (select case when d.id is null then 'not_public' when d.rating is null then 'unrated' when d.rating = 'UA16' then 'ua16'
    when d.language <> $1 then 'language' when not exists (select from app.eligible_dramas e where e.id = d.id) then 'not_ready' end as code) why
  where code is not null order by n`;
/** One row when the shelf still stands at revision $2; two editors meet at this row. */
const RAISE = `insert into app.pick_shelves as s (language, revision)
  select $1, 1 where $2::integer = 0 or exists (select from app.pick_shelves where language = $1)
  on conflict (language) do update set revision = s.revision + 1 where s.revision = $2`;
const EMPTY = "delete from app.picks where language = $1";
const FILL = `insert into app.picks (language, place, drama_id, starts_at, ends_at)
  select $1, n, id, starts, ends from unnest($2::uuid[], $3::timestamptz[], $4::timestamptz[]) with ordinality pick (id, starts, ends, n)`;

const languageOf = (word: string): string => {
  const known = PicksLanguage.safeParse(word);
  if (!known.success) throw new Refused("NOT_FOUND");
  return known.data;
};
async function editorOnly(c: PoolClient): Promise<void> {
  const { rows } = await c.query<{ may: boolean }>(MAY);
  if (rows[0]?.may !== true) throw new Refused("FORBIDDEN");
}
async function shelf(c: PoolClient, language: string): Promise<object | undefined> {
  return (await c.query<{ revision: number }>(READ, [language])).rows[0];
}

@Controller("api/v1/staff/picks")
export class StaffPicksController {
  @Get(":language")
  async read(@Param("language") word: string, @Res() res: Response): Promise<void> {
    await signed(res, async (me) => {
      const found = await asMember(me, async (c) => {
        await editorOnly(c);
        return shelf(c, languageOf(word));
      });
      res.status(200).json(found);
    });
  }

  @Put(":language")
  async save(
    @Req() req: Request,
    @Param("language") word: string,
    @Res() res: Response,
  ): Promise<void> {
    await signed(res, async (me) => {
      const saved = await asMember(me, async (c) => {
        await editorOnly(c);
        const [language, revision, { picks }] = [
          languageOf(word),
          expected(req),
          input(PicksInput, req),
        ];
        const ids = picks.map((pick) => pick.drama_id);
        const bad = await c.query<{ path: string }>(BAD, [language, ids]);
        if (bad.rows.length > 0) throw new Refused("VALIDATION_FAILED", { issues: bad.rows });
        const raised = await c.query(RAISE, [language, revision]);
        if (raised.rowCount === 0) throw new Refused("REVISION_CHANGED");
        await c.query(EMPTY, [language]);
        const times = [picks.map((pick) => pick.starts_at), picks.map((pick) => pick.ends_at)];
        await c.query(FILL, [language, ids, ...times]);
        return shelf(c, language);
      });
      res.status(200).json(saved);
    });
  }
}
