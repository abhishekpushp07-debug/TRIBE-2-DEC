// VD-615 (plan 07): the last 60 minutes and 48 hours of a channel, a drama or an episode. 0252 adds the numbers up and keeps the
// rule for small groups; here they get their words, the releases that stand on the line, and the followers.
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import { studioDb, withActor } from "../../db";
import { Refused, pathId, signed } from "../catalogue/reply";
import { isId } from "../shared";
import { NOTES, type Told, dayNote, lineOf } from "./live-parts";

type Numbers = (number | null)[];
interface Span {
  from: string;
  state: Told;
  views: Numbers;
  watched_ms: Numbers;
  total: object;
  best: object[];
}
interface Page {
  ends_at: string;
  minutes: Span;
  hours: Span;
  days: { day: string; views: number; watched_ms: number; live_views: number }[];
}
const STEP = { minutes: 60_000, hours: 3_600_000 };

/** Nothing is drawn or said for the time before the release: a zero there would be a false one. */
function spanOf(kind: keyof typeof STEP, page: Page, since: Date | null): object {
  const { [kind]: span, ends_at: ends } = page;
  const counted = since !== null && since < new Date(ends);
  const start = counted ? (since.getTime() - Date.parse(span.from)) / STEP[kind] : Infinity;
  const drawn = (numbers: Numbers) => numbers.map((n, i) => (i + 1 > start ? n : null));
  const [views, watched] = [drawn(span.views), drawn(span.watched_ms)];
  return { ...span, views, watched_ms: watched, note: counted ? NOTES[kind][span.state] : null };
}

/** $1 channel, $2 drama or null, $3 episode or null, $4 where the 48 hours begin. */
const AROUND = `
select now() as now,
  (select min(greatest(d.published_at, e.published_at)) from app.dramas d left join app.episodes e on e.id = $3
     where d.channel_id = $1 and ($2::uuid is null or d.id = $2) and ($3::uuid is null or e.published_at is not null)) as since,
  (select coalesce(json_agg(r order by r.at desc), '[]') from (
     select greatest(e.published_at, d.published_at) as at, d.id as drama_id, d.title, min(e.number) as "from", max(e.number) as "to"
     from app.dramas d join app.episodes e on e.drama_id = d.id and e.state = 'published'
     where d.channel_id = $1 and ($2::uuid is null or d.id = $2) and ($3::uuid is null or e.id = $3) and greatest(e.published_at, d.published_at) >= $4
     group by 1, 2, 3 order by 1 desc limit 50) r) as releases,
  json_build_object('count', coalesce((select n from app.target_counts where target_id = $1 and metric = 'follows'), 0),
    'as_of', (select passed_at from app.count_passes where name = 'fold')) as followers`;
interface Around {
  now: Date;
  since: Date | null;
  releases: object[];
  followers: object;
}

type Scope = readonly [channel: string, drama: string | null, episode: string | null];
async function livePage(c: PoolClient, scope: Scope): Promise<object> {
  const found = await c.query<{ page: Page | null }>("select app.live_page($1, $2, $3) as page", [
    ...scope,
  ]);
  const page = found.rows[0]?.page;
  if (!page) throw new Refused("NOT_FOUND");
  const { rows } = await c.query<Around>(AROUND, [...scope, page.hours.from]);
  const [around] = rows;
  if (!around) throw new Refused("NOT_FOUND");
  const { now, since, releases, followers } = around;
  const ends = new Date(page.ends_at);
  return {
    ends_at: page.ends_at,
    ...lineOf({ ends, now, since }),
    minutes: spanOf("minutes", page, since),
    hours: spanOf("hours", page, since),
    releases,
    followers,
    days: page.days.map((day) => ({ ...day, note: dayNote(day) })),
  };
}

/** One of the two narrower scopes. An id that cannot exist is one that does not. */
function asked(req: Request, name: "drama" | "episode"): string | null {
  const id = req.query[name];
  if (id === undefined || isId(id)) return id ?? null;
  throw new Refused("NOT_FOUND");
}
@Controller("api/v1/studio/channels/:id/live")
export class LiveController {
  @Get()
  read(@Req() req: Request, @Res() res: Response): Promise<void> {
    return signed(res, async (me) => {
      const scope = [pathId(req), asked(req, "drama"), asked(req, "episode")] as const;
      res.json(await withActor(studioDb(), me.ctx, (c) => livePage(c, scope)));
    });
  }
}
