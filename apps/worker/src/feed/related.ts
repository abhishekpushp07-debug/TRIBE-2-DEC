// VD-410 (plan 07): what the viewers of a drama watched next. Counted once a day from the last eight days; only links that
// 20 different people made are kept, and nobody's name with them. The API fills the rest of a list from the shared ones.
import { type Desk, inWorker, indiaDay } from "./tx";

const LOCK = "select pg_try_advisory_xact_lock(hashtext('app.related')) as mine";
/**
 * $1 is today in India. One viewer adds his last 50 dramas at most. A drama everybody watches follows everything, so a link
 * counts less the more viewers its second drama has.
 */
const LINK = `
with seen as (
    select viewer_id, drama_id, min(day) as day from app.viewer_days where day between $1::date - 7 and $1::date
    group by 1, 2 having sum(watched_ms) >= 30000),
  last as materialized (
    select * from (select *, row_number() over (partition by viewer_id order by day desc, drama_id) as place from seen) s where place <= 50),
  crowd as (select drama_id, count(*) as viewers from last group by 1),
  links as (
    select a.drama_id, b.drama_id as next, count(*) as viewers from last a join last b on b.viewer_id = a.viewer_id and b.drama_id <> a.drama_id and b.day >= a.day
    group by 1, 2 having count(*) >= 20),
  best as (
    select l.drama_id, l.next, row_number() over (partition by l.drama_id order by l.viewers / sqrt(c.viewers) desc, l.next) as place
    from links l join crowd c on c.drama_id = l.next
    where exists (select from app.dramas d where d.id = l.drama_id) and exists (select from app.dramas d where d.id = l.next)),
  new as materialized (select drama_id, array_agg(next order by place) as dramas from best where place <= 10 group by 1),
  gone as (delete from app.related r where not exists (select from new n where n.drama_id = r.drama_id))
insert into app.related as r (drama_id, dramas) select * from new
  on conflict (drama_id) do update set dramas = excluded.dramas where r.dramas <> excluded.dramas`;

/** Answers how many dramas got other links than before. */
export function refreshLinks(desk: Desk, now: Date): Promise<number> {
  return inWorker(desk, async (client) => {
    const { rows } = await client.query<{ mine: boolean }>(LOCK);
    if (rows[0]?.mine !== true) return 0;
    return (await client.query(LINK, [indiaDay(now)])).rowCount ?? 0;
  });
}
