// VD-404 (plan 07): the first shows of new dramas. Every minute the released ones enter, a copy of a video that had its trial
// does not, what the rollup counted is read, and the list "trial" of each language says which dramas are for which part of
// the viewers. After 500 shows the numbers of the drama decide alone.
import { LANGUAGES } from "@tribe/validators";
import type { PoolClient } from "pg";
import { overlap } from "../safety/overlap";
import { bands, mirror } from "../safety/print";
import { GOAL, type Open, plan } from "./trial-plan";
import { type Desk, inTurn, indiaDay } from "./tx";

const NEW = `
select e.id, e.media_id as media from app.eligible_dramas e
where e.rating <> 'UA16' and e.published_at > $1::timestamptz - interval '28 days' and not exists (select from app.trials t where t.drama_id = e.id)
order by e.published_at, e.id limit 200`;
/** $1 a file. Whether another drama had a trial with the same bytes. */
const SAME = `
select from app.media_assets me join app.media_assets o on o.sha256 = me.sha256 and o.kind = 'episode' and o.drama_id <> me.drama_id
  join app.trials t on t.drama_id = o.drama_id and t.state <> 'copy' where me.id = $1 limit 1`;
/** $1 a file, $2 the pieces of its print. The files of other dramas' trials that share the most of them. */
const NEAR = `
with near as materialized (select print_id, count(*) as n from app.print_bands where band = any ($2) group by 1 having count(*) >= 3)
select f.hashes from near join app.fingerprints f on f.seq = near.print_id join app.media_assets o on o.id = f.media_id
  join app.trials t on t.drama_id = o.drama_id and t.state <> 'copy'
where o.drama_id <> (select drama_id from app.media_assets where id = $1) order by near.n desc limit 40`;
/** The same bytes, or at least half of the video shows the same pictures: an opening that all dramas of a channel share is less. */
async function hadTrial(client: PoolClient, media: string): Promise<boolean> {
  const same = await client.query(SAME, [media]);
  if (same.rows.length > 0) return true;
  const own = await client.query<{ seconds: number; hashes: Buffer }>(
    "select seconds, hashes from app.fingerprints where media_id = $1",
    [media],
  );
  const [found] = own.rows;
  if (!found) return false; // made before there were prints
  const print = { ...found, mirrored: mirror(found.hashes) };
  const pieces = [...bands(print.hashes), ...bands(print.mirrored)];
  const near = await client.query<{ hashes: Buffer }>(NEAR, [media, pieces]);
  return near.rows.some(
    ({ hashes }) => (overlap(print, hashes)?.seconds ?? 0) >= print.seconds / 2,
  );
}
/** One after the other, so that of two copies released in the same minute the second finds the first. */
async function enter(client: PoolClient, now: Date): Promise<void> {
  const { rows } = await client.query<{ id: string; media: string }>(NEW, [now]);
  for (const { id, media } of rows) {
    const state = (await hadTrial(client, media)) ? "copy" : "open";
    await client.query("insert into app.trials (drama_id, state) values ($1, $2)", [id, state]);
  }
}

/** $1 is today in India. The shows of a language on one day: those since yesterday began, by the days that is. */
const OPEN = `
with open as materialized (
    select t.*, d.language, d.channel_id, d.published_at, exists (select from app.eligible_dramas e where e.id = d.id and e.rating <> 'UA16') as shown
    from app.trials t join app.dramas d on d.id = t.drama_id where t.state = 'open'),
  counts as materialized (
    select c.drama_id, d.language, sum(c.n) as shows, coalesce(sum(c.n) filter (where c.day >= $1::date - 1), 0) as lately from app.day_counts c join app.dramas d on d.id = c.drama_id
    where c.kind = 'trial' and c.day >= least($1::date - 1, (select min(published_at)::date - 1 from open)) group by 1, 2)
select o.drama_id as id, o.language, o.channel_id, o.shown, o.share, o.shows as before, coalesce(c.shows, 0)::integer as shows,
  (select coalesce(sum(l.lately), 0) from counts l where l.language = o.language)::float / (1 + $2::float / 24) as daily
from open o left join counts c on c.drama_id = o.drama_id order by o.published_at, o.drama_id`;
interface Row extends Open {
  readonly language: string;
  readonly daily: number;
}
/** $1 the plan, $2 now, $3 today in India. */
const WRITE = `
update app.trials t set share = n.share, most = greatest(t.most, n.share), shows = n.shows, due = $3::date + n.days, state = case when n.shows >= ${GOAL} then 'done' else 'open' end,
  ended_at = case when n.shows >= ${GOAL} then $2::timestamptz end,
  shows_2d = coalesce(t.shows_2d, case when n.shows >= ${GOAL} or $2::timestamptz >= d.published_at + interval '48 hours' then n.shows end)
from json_to_recordset($1) as n (id uuid, share float8, shows integer, days integer) join app.dramas d on d.id = n.id
where t.drama_id = n.id and ((t.share, t.shows, t.due) is distinct from (n.share, n.shows, $3::date + n.days) or (t.shows_2d is null and $2::timestamptz >= d.published_at + interval '48 hours'))`;
/** $1 the lists, $2 now. A phone's list is a minute old at most, so these do not wait for ten like the others. */
const LISTS = `
insert into app.feed_lists (kind, language, version, dramas, shares, built_at)
  select 'trial', n.language, coalesce(o.version, 0) + 1, n.dramas, n.shares, $2 from json_to_recordset($1) as n (language text, dramas uuid[], shares float8[])
  left join lateral (select l.version, l.dramas, l.shares from app.feed_lists l where l.kind = 'trial' and l.language = n.language and l.genre = '' order by l.version desc limit 1) o on true
  where (o.dramas, o.shares) is distinct from (n.dramas, n.shares) and (cardinality(n.dramas) > 0 or o.version is not null)`;
const CLOCK = `
select w.counted, coalesce(extract(epoch from w.counted - r.counted_to), 0)::float / 60 as minutes, $1::timestamptz - w.counted > interval '5 minutes' as late
from (select min(done_to) as counted from app.watch_rolls) w left join app.rank_runs r on r.job = 'trials'`;
const NOTE = `insert into app.rank_runs values ('trials', $1) on conflict (job) do update set counted_to = excluded.counted_to`;
interface Clock {
  counted: Date;
  /** Since the last count. */
  minutes: number;
  late: boolean;
}

/** One round. While the rollup stands still nobody can say how far a drama is, so the pool is empty and its places stay with the feed. */
export function runTrials(desk: Desk, now: Date): Promise<number> {
  return inTurn(desk, "app.trials", async (client) => {
    await enter(client, now);
    const [clock] = (await client.query<Clock>(CLOCK, [now])).rows;
    if (!clock) return 0;
    const today = indiaDay(now);
    const hour = (now.getTime() / 3_600_000 + 5.5) % 24;
    const { rows } = await client.query<Row>(OPEN, [today, hour]);
    const plans = LANGUAGES.map((language) => {
      const open = rows.filter((row) => row.language === language && row.shows < GOAL);
      const planned = clock.late
        ? []
        : plan(open, { minutes: clock.minutes, daily: open[0]?.daily ?? 0 });
      return { language, planned, pool: planned.filter(({ share }) => share > 0) };
    });
    const planned = new Map(plans.flatMap((one) => one.planned.map((drama) => [drama.id, drama])));
    const written = rows.map(({ id, shows }) => ({
      share: 0,
      days: null,
      ...planned.get(id),
      id,
      shows,
    }));
    await client.query(WRITE, [JSON.stringify(written), now, today]);
    const lists = plans.map(({ language, pool }) => ({
      language,
      dramas: pool.map(({ id }) => id),
      shares: pool.map(({ share }) => share),
    }));
    const saved = await client.query(LISTS, [JSON.stringify(lists), now]);
    await client.query(NOTE, [clock.counted]);
    return saved.rowCount ?? 0;
  });
}
