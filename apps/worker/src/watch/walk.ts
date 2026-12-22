// VD-612, VD-613: every five minutes, what people watched and tapped since the last step goes into the rows of these people and,
// by what each row gives more or less than before, into the numbers a creator reads. It follows the rollup and never holds it up.
import type { Pool, PoolClient } from "pg";
import { asWorker } from "./tx";
import { WALK } from "./walk-sql";

interface Step {
  shard: number;
  from: string;
  to: string;
  since: string;
  keep: string;
}
// A record may come 7 days late, and people count once in a week: what is kept reaches back to the Monday before.
const NEXT = `
select w.shard, w.done_to::text as "from", least(r.done_to, w.done_to + make_interval(secs => w.span_s))::text as "to", w.stepped_at::text as since,
    (date_trunc('week', (w.done_to - interval '8 days') at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')::text as keep
  from app.walk_rolls w, (select min(done_to) as done_to from app.watch_rolls) r
  where r.done_to >= w.done_to + interval '5 minutes' order by w.done_to, w.shard limit 1 for update of w skip locked`;

// Clearing or removing takes the rows it touches, those of the account's guests too. A clear without a beginning takes them all,
// one of an hour or a day those with a visit in it. A row that began after it stays.
const FORGET = `
delete from app.walkers w using app.watch_spans s
    cross join lateral (select s.viewer_id as id union all select j.guest_id from app.watch_joins j where j.account_id = s.viewer_id) who
  where w.viewer_id = who.id and uuid_hash(w.drama_id) & 3 = $2 and s.kind <> 'pause' and s.until_ms >= extract(epoch from $1::timestamptz - interval '1 minute') * 1000
    and s.until_ms < extract(epoch from now() + interval '1 day') * 1000 and coalesce(extract(epoch from w.began) * 1000 < s.until_ms, true)
    and case when s.episodes is not null then exists (select from app.episodes e where e.id = any (s.episodes) and e.drama_id = w.drama_id)
      else s.from_ms = 0 or exists (select from unnest(w.visits) v where upper(v.seconds) * 1000 >= s.from_ms) end`;

const DONE = `
update app.walk_rolls set done_to = $1, stepped_at = now(),
    span_s = case when took < 5 then least(3600, span_s * 2) when took > 12 then greatest(60, span_s / 2) else span_s end
  from (select extract(epoch from clock_timestamp() - now()) as took) t where shard = $2`;

/** After a failure the step that was too big is tried again at half its size. */
const LESS =
  "update app.walk_rolls set span_s = greatest(60, span_s / 2) where done_to = (select min(done_to) from app.walk_rolls)";

async function step(c: PoolClient): Promise<boolean> {
  const [next] = (await c.query<Step>(NEXT)).rows;
  if (!next) return false;
  // As in the rollup: today's tables have no statistics worth trusting, so they are read by their indexes.
  await c.query("set local enable_seqscan = off");
  await c.query(FORGET, [next.since, next.shard]);
  await c.query(WALK, [next.from, next.to, next.since, next.keep, next.shard]);
  await c.query(DONE, [next.to, next.shard]);
  return true;
}

/** Walks one span of one shard. False: less than five minutes wait everywhere, or other workers are on it. */
export async function walk(pool: Pool, worker: string): Promise<boolean> {
  try {
    return await asWorker(pool, worker, step);
  } catch (error) {
    await asWorker(pool, worker, (c) => c.query(LESS));
    throw error;
  }
}
