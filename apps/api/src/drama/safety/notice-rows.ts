// The notices of a creator as they are read (VD-706): one for each act, and what the act met as its lines.
import type { PoolClient } from "pg";
import { type Notice, type Said, inBoth, linkOf } from "./notice-texts";
import type { Both } from "./notice-words";

const PLACE = `left join app.episodes e on e.id = n.episode_id
    left join app.dramas d on d.id = coalesce(e.drama_id, case when n.target_kind = 'drama' then n.target_id end)`;
const THING = `n.id, n.target_kind as "targetKind", n.target_id as "targetId", d.title as drama, e.number as episode, n.at_second as second,
    app.can_counter(n.restriction_id) as "canCounter"`;
// appeal: how it stands, or "possible" as long as one can be sent. Of several lines the one that asks most of the creator counts.
const heads = (whose: string, which: string): string => `with n as (
    select * from app.notices where head_id is null and ${whose} order by created_at desc, id desc limit 100)
  select ${THING}, n.kind, n.rule, n.until, n.detail, n.created_at as "createdAt", app.appeal_until(n.kind, n.created_at) as "appealUntil", l.count, l.appeal,
      case when n.kind = 'lifted' then app.still_held(n.target_kind, n.target_id) end as "left", (select s.level from app.strikes s where s.id = n.strike_id) as level
    from n ${PLACE} cross join lateral (select count(*)::int as count,
        (array_agg(s order by array_position('{possible,open,overturned,rated,upheld}', s)))[1] as appeal
      from app.notices x cross join lateral app.appeal_state(x) s where x.id = n.id or x.head_id = n.id) l
  union all select b.id, 'service', b.id, null, null, null, false, b.kind, 'rules', null, null, b.created_at, null, 1, null, null, null
    from app.broadcasts b where ${which}
  order by "createdAt" desc, id desc limit 100`;
const MINE = heads("owner_id = app.me()", "true");
// By its number: the rows' own policy says who may open it.
const ONE = heads("id = $1", "b.id = $1");
const LINES = `select ${THING}, app.appeal_state(n) as appeal from app.notices n ${PLACE}
  where n.id = $1 or n.head_id = $1 order by d.title, e.number, n.id limit 1000`;

type Line = Pick<Notice, "targetKind" | "drama" | "episode" | "second" | "appeal"> & {
  id: string;
  targetId: string;
  canCounter: boolean;
};

/** All of them, or the one with this id. */
export async function noticesOf(
  c: PoolClient,
  id: string | null,
): Promise<(Notice & Both<Said> & { link: string | null })[]> {
  const { rows } = await c.query<Notice>(id === null ? MINE : ONE, id === null ? [] : [id]);
  return rows.map((n) => ({ ...n, link: linkOf(n), ...inBoth(n) }));
}
export async function linesOf(c: PoolClient, id: string): Promise<Line[]> {
  return (await c.query<Line>(LINES, [id])).rows;
}
