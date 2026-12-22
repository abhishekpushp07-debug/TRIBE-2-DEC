// VD-615 (plan 07): the numbers of the last hours, for the live page of a creator. The rollup adds each record to its minute in the
// same statement that counts the day, so the two never tell different stories. A record that comes two hours after its minute or
// later counts for the day alone. When an hour is that old, its minutes are folded into one row, and leave.
import type { Pool, PoolClient } from "pg";
import { asWorker } from "./tx";

const ON_TIME = "interval '2 hours'";
/** Watch time and pictures of one viewer on one episode and day count for at most ten times the episode, as in the day. */
const MOST = "case when f.dur > 0 then least(86400000, f.dur * 10) else 86400000 end";
const PLAYED =
  "(case when f.real_ms < f.watched_ms then f.played_ms * f.real_ms / f.watched_ms else f.played_ms end)::integer";
/** A part of PLAYS: after timed, the new records with the time that counts, and ranked, which says which plays count. */
export const MINUTES = `
  summed as (
    select date_trunc('minute', f.happened) as minute, f.at, f.v, f.e, f.drama_id, ${MOST} as most, f.real_ms::integer as w, f.w0 + sum(f.real_ms::integer) over mine as w1,
      ${PLAYED} as y, f.y0 + sum(${PLAYED}) over mine as y1
    from timed f join ranked r using (on_day, v, e, play) where r.nth <= 10
    window mine as (partition by f.on_day, f.v, f.e order by f.happened, f.h)),
  put_minutes as (
    insert into app.live_minutes as m (at, episode_id, drama_id, channel_id, views, watched_ms, viewers)
    select s.minute, s.e, s.drama_id, d.channel_id, sum(s.views), sum(s.watched), (array_agg(uuid_hash(s.v)))[1:10]
      from (select minute, e, drama_id, v, count(*) filter (where y1 - y < 3000 and least(most, y1) >= 3000)::integer as views, sum((least(most, w1) - least(most, w1 - w))::integer) as watched
          from summed where at < minute + ${ON_TIME} and w + y > 0 group by 1, 2, 3, 4) s
      join app.dramas d on d.id = s.drama_id group by 1, 2, 3, 4 order by 1, 2
    on conflict (at, episode_id) do update set views = m.views + excluded.views, watched_ms = m.watched_ms + excluded.watched_ms,
      viewers = app.ten_people(m.viewers, excluded.viewers)),`;

/** The oldest hour of India that is not folded and to which no play can be added any more. */
const DUE = `
with folded as (select coalesce(max(at) + interval '1 hour', '-infinity') as until from app.live_hours),
  next as (select date_trunc('hour', min(m.at), 'Asia/Kolkata') as at from app.live_minutes m, folded where m.at >= folded.until)
select at::text from next where at + interval '1 hour' + ${ON_TIME} <= (select min(done_to) from app.watch_rolls)`;
const FOLD = `
insert into app.live_hours (at, episode_id, drama_id, channel_id, views, watched_ms, few_views, few_ms, few)
  select $1, episode_id, drama_id, channel_id, (s).views, (s).watched_ms, (s).few_views, (s).few_ms, (s).few from (
    select episode_id, drama_id, channel_id, app.together(app.live_cell(views, watched_ms, viewers)) as s
      from app.live_minutes where at >= $1 and at < $1::timestamptz + interval '1 hour' group by 1, 2, 3) h
  on conflict do nothing`;
// One minute or one hour at a time: a small transaction, on rows that nobody writes any more.
const LEAVE = [
  `delete from app.live_minutes where at = (select min(at) from app.live_minutes) and at < (select max(at) + interval '1 hour' from app.live_hours)`,
  `delete from app.live_hours where at = (select min(at) from app.live_hours) and at < (select max(at) - interval '71 hours' from app.live_hours)`,
];

async function fold(c: PoolClient): Promise<boolean> {
  // Two workers at once would fold the same hour twice over, for nothing.
  const free = await c.query("select where pg_try_advisory_xact_lock(hashtext('live_hours'))");
  if (free.rowCount === 0) return false;
  const [hour] = (await c.query<{ at: string }>(DUE)).rows;
  if (hour) {
    await c.query(FOLD, [hour.at]);
    return true;
  }
  let gone = 0;
  for (const sql of LEAVE) gone += (await c.query(sql)).rowCount ?? 0;
  return gone > 0;
}
/** One step: folds an hour, or lets one old minute and one old hour go. False: nothing is due. */
export const foldHours = (pool: Pool, worker: string): Promise<boolean> =>
  asWorker(pool, worker, fold);
