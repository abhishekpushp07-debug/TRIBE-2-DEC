// VD-401, VD-423 (plan 07): one page of one shared list, the same bytes for everyone. The worker decided the order; this
// read only leaves out what may no longer be shown, so a takedown or a higher rating never waits for a new list.
import { Controller, Get, Param, Req, Res } from "@nestjs/common";
import { FeedQuery, validate } from "@tribe/validators";
import type { Request, Response } from "express";
import { db } from "../../db";
import { sendProblem } from "../../problem";
import { Page, missing, publicJson } from "../edge";
import { isId } from "../shared";
import { type Card, WHOLE, cardsOf, named, shown } from "./cards";

const CARDS = 20;

/**
 * $1 the list, $2 its language, $3 its genre or '', $4 the version the reader is in or null, $5 and $6 the first and last
 * place. A version that is gone is answered from the newest one, and a drama that no longer fits the list is left out. A UA16 drama's episode has no package here (ruling 3).
 */
export const PAGE = `
  with list as (
    select l.version, l.dramas from app.feed_lists l where l.kind = $1 and l.language = $2 and l.genre = $3
    order by l.version = $4 desc nulls last, l.version desc limit 1)
  select list.version, cardinality(list.dramas) as total, ${cardsOf(
    "unnest(list.dramas[$5:$6]) with ordinality as spot (id, place)",
    `(e.rating = 'UA16') = ($1 = 'ua16') and e.language = $2 and ($3 = '' or $3 = any (e.genres)) and ($1 <> 'complete' or ${WHOLE})`,
  )} as dramas
  from list`;

interface List {
  version: number;
  total: number;
  dramas: Card[];
}
/**
 * VD-404.03: of every 20 places of the feed these 3 belong to dramas that still need their first shows. The phone fills them
 * from the list "trial" of the language, in its viewer's own order, so this page stays one answer for everyone.
 */
const TRIAL = { places: [4, 9, 16], of: 20 };

/** A list nobody has built yet is an empty one: version 0, and its end. */
const NONE: List = { version: 0, total: 0, dramas: [] };

async function feedPage({ list, language, genre, version, page }: FeedQuery): Promise<Page> {
  const last = page * CARDS;
  const values = [list, language, genre ?? "", version ?? null, last - CARDS + 1, last];
  const { rows } = await db().query<List>(PAGE, values);
  const found = rows[0] ?? NONE;
  const body = {
    version: found.version,
    total: found.total,
    next: last < found.total ? page + 1 : null,
    trial: list === "feed" ? TRIAL : null,
    dramas: found.dramas.map(shown),
  };
  return new Page(body, { about: named(found.dramas) });
}

/**
 * VD-410: twenty dramas beside a drama. Nothing is built for a single drama but its links, so one released a minute ago has a
 * full list, and a million dramas need no rebuild.
 *
 * $1 is the drama. In this order: four that its viewers watched next in its language, its genres in its language, more links, its
 * language, and trending in the others for a language with few dramas. `own`: offers that stand before all these, with a step
 * below 0 (the end card); they alone may be rated UA16.
 */
export const related = (most: number, own = ""): string => `
with me as (select id, channel_id, language, genres, rating, next_drama_id from app.dramas where id = $1 and state = 'published' and not held),
  offers as (${own}
    select u.id, case when u.place <= 4 then 0 else 2 end as step, u.place from me join app.related r on r.drama_id = me.id
      cross join unnest(r.dramas) with ordinality u (id, place) join app.dramas n on n.id = u.id and n.language = me.language
    union all
    select u.id, case when l.genre = '' then 3 else 1 end, u.place from me join app.newest_lists l
      on l.kind = 'feed' and l.language = me.language and l.genre = any (me.genres || '{""}'::text[])
      cross join unnest(l.dramas[1:60]) with ordinality u (id, place)
    union all
    select u.id, 4, u.place from me join app.newest_lists l on l.kind = 'trending' and l.genre = '' and l.language <> me.language
      cross join unnest(l.dramas[1:20]) with ordinality u (id, place)),
  ranked as (select id, min(step * 1000 + place) as rank from offers where id <> $1 group by id),
  best as materialized (
    select r.id, row_number() over (order by r.rank, r.id) as place from (select * from ranked order by rank, id) r
    cross join lateral (select from app.eligible_dramas e where e.id = r.id and (e.rating <> 'UA16' or r.rank < 0) limit 1) e order by r.rank, r.id limit ${most})
select me.channel_id, me.language, ${cardsOf("best spot", "true")} as dramas from me`;
const RELATED = related(20);

interface Beside {
  channel_id: string;
  language: string;
  dramas: Card[];
}
async function relatedTo(id: string): Promise<Page | null> {
  const { rows } = await db().query<Beside>(RELATED, [id]);
  const [row] = rows;
  if (!row) return null;
  const about = [id, row.channel_id, ...named(row.dramas)];
  return new Page({ language: row.language, dramas: row.dramas.map(shown) }, { about });
}

@Controller("api/v1/public")
export class FeedController {
  @Get("feed")
  async page(@Req() req: Request, @Res() res: Response): Promise<void> {
    const asked = validate(FeedQuery, req.query);
    if (!asked.ok) {
      sendProblem(res, "VALIDATION_FAILED", { issues: asked.issues });
      return;
    }
    const { list, language, genre = "", version = "", page } = asked.value;
    const key = ["feed", list, language, genre, version, page].join(":");
    await publicJson(req, res, key, "feed", () => feedPage(asked.value));
  }
  @Get("dramas/:id/related")
  async related(@Req() req: Request, @Param("id") id: string, @Res() res: Response): Promise<void> {
    if (isId(id)) await publicJson(req, res, `related:${id}`, "feed", () => relatedTo(id));
    else missing(res);
  }
}
