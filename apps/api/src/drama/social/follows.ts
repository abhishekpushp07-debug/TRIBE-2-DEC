// VD-511.04, VD-511.07: what I follow, the one with the newest episode on top, each drama with the number of episodes I have
// not seen. What went away stands beside the list with its reason, so the phone says one line, and comes back with it.
import { Controller, Get, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { SEEN } from "../feed/continue";
import { asMember } from "../feed/member";
import { caller, pageEnd, paged, reply } from "./input";

const PAGE = 50;
const OUT = "e.state = 'published' and not e.held";
const MINE = `mine as (select m.target_id as id, m.alerts, case when d.id is not null then 'drama' when c.id is not null then 'channel' end as kind,
      coalesce(d.title, c.name) as name
    from app.marks m left join app.dramas d on d.id = m.target_id and d.state = 'published' and not d.held
      left join app.channels c on c.id = m.target_id and c.state = 'active'
    where m.account_id = $1 and m.kind = 'follow')`;
const newest = (drama: string) =>
  `(select r.released_at from app.releases r join app.episodes e on e.id = r.episode_id
    where r.drama_id = ${drama} and ${OUT} order by r.released_at desc limit 1)`;
// The newest episode of a channel is that of any of its dramas. What has none stands at the end.
const FOLLOWS = `with ${MINE},
  dated as (select mine.*, coalesce(case kind when 'drama' then ${newest("mine.id")} else (select max(${newest("o.id")})
      from app.dramas o where o.channel_id = mine.id and o.state = 'published' and not o.held) end, 'epoch') as at
    from mine where kind is not null),
  page as (select * from dated where $2::numeric is null or (at, id) < (to_timestamp($2::float8), $3::uuid)
    order by at desc, id desc limit ${String(PAGE)})
  select p.id, p.kind, p.name, p.alerts, nullif(p.at, 'epoch') as newest_at,
      case p.kind when 'drama' then (select count(*)::int from app.episodes e where e.drama_id = p.id and ${OUT} and not exists (
        select from app.viewer_places w where w.viewer_id = $1 and w.episode_id = e.id and ${SEEN})) end as unseen,
      extract(epoch from p.at)::text as place
    from page p order by p.at desc, p.id desc`;
// A channel is known by what its departure says; his own he can see, whatever became of it.
const GONE = `with ${MINE} select id, coalesce(app.gone_reason(id), 'unavailable') as reason,
    case when exists (select from app.channels c where c.id = mine.id) or exists (select from app.departures x where x.id = mine.id and x.channel_id is not null)
      then 'channel' else 'drama' end as kind
  from mine where kind is null order by id`;

@Controller("api/v1/me/follows")
export class FollowsController {
  @Get()
  async read(@Query("after") after: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res);
    const end = session && pageEnd(res, after, "time");
    if (!end) return;
    const me = session.accountId;
    const body = await asMember(session, async (c) => {
      const page = await c.query<{ id: string; place: string }>(FOLLOWS, [me, ...end]);
      const gone = end[0] === null ? (await c.query(GONE, [me])).rows : [];
      return { ...paged(page.rows, PAGE, (row) => row.id), gone };
    });
    reply(res, body);
  }
}
