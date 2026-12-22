// VD-411, VD-412 (plan 07): home of one language: its shelves with their first cards, and the chips. One shared answer, made in
// one read from the lists the worker built.
import { Controller, Get, Req, Res } from "@nestjs/common";
import { HomeQuery, validate } from "@tribe/validators";
import type { Request, Response } from "express";
import { db } from "../../db";
import { sendProblem } from "../../problem";
import { Page, publicJson } from "../edge";
import { COMPLETE, cardsOf, inOrder, named } from "./cards";
import { type Shelf, shelvesOf } from "./shelves";

const FITS = `d.rating <> 'UA16' and d.language = $1 and (shelf.genre = '' or shelf.genre = any (d.genres)) and (shelf.kind <> 'complete' or ${COMPLETE})`;
/**
 * $1 is the language. A genre needs ten dramas that can be played now. The five genre shelves are those trending holds most of.
 * Each shelf brings 30 candidates, so that ten are left when the first shelves take some away. Dramas are looked up one by one by
 * their key: a join would read the whole table.
 */
const HOME = `
with lists as materialized (
    select kind, genre, version, dramas from app.newest_lists
    where language = $1 and (genre = '' and kind in ('trending', 'fresh', 'complete') or genre <> '' and kind = 'feed')),
  chips as materialized (
    select l.genre, l.version, l.dramas from lists l where l.genre <> '' and 10 = (select count(*) from (
      select from unnest(l.dramas[1:200]) u (id) cross join lateral (select from app.eligible_dramas e
        where e.id = u.id and e.rating <> 'UA16' and e.language = $1 and l.genre = any (e.genres) limit 1) e limit 10) ten)),
  loved as (
    select c.genre, count(*) as n from lists l cross join unnest(l.dramas) u (id)
    cross join lateral (select d.genres from app.dramas d where d.id = u.id limit 1) d
    join chips c on c.genre = any (d.genres) where l.kind = 'trending' group by 1 order by n desc, c.genre limit 5),
  live as (select drama_id, place from app.picks where language = $1 and starts_at <= now() and ends_at > now()),
  shelf as (
    select array_position('{trending,fresh}', kind) as place, kind, genre, version, dramas[1:30] as dramas from lists where kind in ('trending', 'fresh')
    union all select 3, 'picks', '', null, (select array_agg(drama_id order by place) from live)
    union all select 3 + row_number() over (order by l.n desc, l.genre), 'genre', c.genre, c.version, c.dramas[1:30] from loved l join chips c using (genre)
    union all select 9, kind, genre, version, dramas[1:30] from lists where kind = 'complete')
select (select coalesce(json_agg(genre order by genre), '[]') from chips) as genres,
  (select coalesce(json_agg(language order by language), '[]') from app.newest_lists where kind = 'feed' and genre = '' and cardinality(dramas) >= 10) as languages,
  (select min(t) from app.picks p cross join lateral (values (p.starts_at), (p.ends_at)) moment (t) where p.language = $1 and t > now()) as until,
  (select coalesce(json_agg(json_build_object('kind', kind, 'genre', genre, 'version', version, 'dramas', cards) order by place), '[]') from (
    select shelf.*, ${cardsOf({ spots: inOrder("shelf.dramas"), where: FITS })} as cards from shelf) s) as shelves`;

interface Row {
  genres: string[];
  languages: string[];
  /** When a pick comes or goes next. */
  until: Date | null;
  shelves: Shelf[];
}
async function homeOf(language: string): Promise<Page> {
  const { rows } = await db().query<Row>({ name: "home_lists", text: HOME, values: [language] });
  const [row] = rows;
  if (!row) throw new Error("no home");
  const { genres, languages, until, shelves } = row;
  const about = shelves.flatMap(({ dramas }) => named(dramas));
  return new Page({ shelves: shelvesOf(shelves), chips: { genres, languages } }, { about, until });
}

@Controller("api/v1/public/home")
export class HomeController {
  @Get()
  async home(@Req() req: Request, @Res() res: Response): Promise<void> {
    const asked = validate(HomeQuery, req.query);
    if (!asked.ok) {
      sendProblem(res, "VALIDATION_FAILED", { issues: asked.issues });
      return;
    }
    const { language } = asked.value;
    await publicJson(req, res, `home:${language}`, "feed", () => homeOf(language));
  }
}
