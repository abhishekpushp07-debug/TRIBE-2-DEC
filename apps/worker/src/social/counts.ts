// VD-508, VD-509: the only writer of target_counts. A like appends a small delta row (0030); this folds them every few
// seconds, so no writer ever waits for another writer's count.
import type { PoolClient } from "pg";

/** One worker transaction, as the outbox engine opens it. */
export type Work = <T>(fn: (c: PoolClient) => Promise<T>) => Promise<T>;

const BATCH = 20_000;
// A comment keeps a copy of its likes and replies, because the order "top" needs them in an index.
// Targets are updated in key order, as the nightly recount locks them.
const FOLD = `with taken as (
    delete from app.count_deltas
      where ctid = any (array(select ctid from app.count_deltas limit $1 for update skip locked))
      returning target_id, metric, delta),
  folded as (
    insert into app.target_counts as t (target_id, metric, n)
      select target_id, metric, sum(delta) from taken group by 1, 2 order by 1, 2
      on conflict (target_id, metric) do update set n = t.n + excluded.n
      returning target_id, metric, n),
  ordered as (
    update app.comments c set likes = coalesce(x.likes, c.likes), replies = coalesce(x.replies, c.replies)
      from (select target_id, max(n) filter (where metric = 'likes') as likes, max(n) filter (where metric = 'replies') as replies
        from folded where metric in ('likes', 'replies') group by 1) x
      where c.id = x.target_id)
  select count(*)::int as n from taken`;
const PASSED = `insert into app.count_passes (name, passed_at) values ($1, coalesce($2::timestamptz, now()))
  on conflict (name) do update set passed_at = greatest(count_passes.passed_at, excluded.passed_at)`;
// Watch records reach the numbers in spans of closed time (0025): up to here each of them is counted.
const ROLLED = "select min(done_to)::text as until from app.watch_rolls";

/** One folder at a time: another one would skip the rows this one holds and state a time that is newer than the counts. */
export async function alone(c: PoolClient): Promise<boolean> {
  const { rows } = await c.query<{ mine: boolean }>(
    "select pg_try_advisory_xact_lock(hashtextextended('fold', 34)) as mine",
  );
  return rows[0]?.mine === true;
}
/** Writes down up to when something is done: the start of this transaction, or the time given. */
export async function passed(c: PoolClient, name: string, until?: string): Promise<void> {
  await c.query(PASSED, [name, until]);
}

/** Folds until nothing is left, then records the time the counts are true for. Returns the delta rows it took. */
export async function foldCounts(work: Work): Promise<number> {
  let total = 0;
  for (;;) {
    const taken = await work(async (c) => {
      if (!(await alone(c))) return 0;
      const rolled = await c.query<{ until: string }>(ROLLED);
      const { rows } = await c.query<{ n: number }>(FOLD, [BATCH]);
      const n = rows[0]?.n ?? 0;
      if (n === BATCH) return n;
      // now() is this transaction's start: every change committed before it is in the counts, and every view of a span that
      // was closed before they were read.
      await passed(c, "fold");
      await passed(c, "views", rolled.rows[0]?.until);
      return n;
    });
    total += taken;
    if (taken < BATCH) return total;
  }
}

const NEXT = `select target_id, metric from app.target_counts
  where metric in ('views', 'likes', 'saves', 'follows', 'likes_left_out', 'saves_left_out', 'follows_left_out', 'comments', 'replies',
      'shares', 'vote_1', 'vote_2', 'vote_3', 'vote_4')
    and (target_id, metric) > ($1::uuid, $2)
  order by target_id, metric limit 100 for update`;
// The rows are locked first and this reads after, so a fold is either wholly in n or wholly still in the deltas.
const REPAIR = `update app.target_counts t set n = x.n
  from (select k.target_id, k.metric,
      case k.metric
        when 'views' then (select coalesce(sum(d.views), 0) from app.episode_days d where d.episode_id = k.target_id or d.drama_id = k.target_id)
        when 'comments' then (select count(*) from app.comments c where (c.episode_id = k.target_id or c.drama_id = k.target_id) and c.state = 'shown')
        when 'replies' then (select count(*) from app.comments c where c.parent_id = k.target_id and c.state = 'shown')
        when 'shares' then (select count(*) from app.shares s where s.target_id = k.target_id and s.counted)
        -- A metric belongs to one of the two tables, so the other one adds nothing.
        else (select count(*) from app.marks m where m.target_id = k.target_id and m.metric = k.metric)
          + (select count(*) from app.votes v where v.target_id = k.target_id and v.metric = k.metric) end
      - coalesce((select sum(d.delta) from app.count_deltas d where d.target_id = k.target_id and d.metric = k.metric), 0) as n
    from unnest($1::uuid[], $2::text[]) k(target_id, metric)) x
  where t.target_id = x.target_id and t.metric = x.metric and t.n <> x.n`;
const COPY = `update app.comments c set likes = coalesce(x.likes, c.likes), replies = coalesce(x.replies, c.replies)
  from (select target_id, max(n) filter (where metric = 'likes') as likes, max(n) filter (where metric = 'replies') as replies
    from app.target_counts where target_id = any ($1::uuid[]) group by 1) x
  where c.id = x.target_id and (c.likes, c.replies) is distinct from (coalesce(x.likes, c.likes), coalesce(x.replies, c.replies))`;

/** The nightly recount from the rows themselves. Returns how many counts were wrong. */
export async function recount(work: Work): Promise<number> {
  let wrong = 0;
  let last = { target_id: "00000000-0000-0000-0000-000000000000", metric: "" };
  for (;;) {
    const { rows, repaired } = await work(async (c) => {
      const page = await c.query<typeof last>(NEXT, [last.target_id, last.metric]);
      const keys = [page.rows.map((r) => r.target_id), page.rows.map((r) => r.metric)];
      const fixed = await c.query(REPAIR, keys);
      await c.query(COPY, [keys[0]]);
      return { rows: page.rows, repaired: fixed.rowCount ?? 0 };
    });
    wrong += repaired;
    const end = rows.at(-1);
    if (end === undefined) break;
    last = end;
  }
  await work((c) => passed(c, "recount"));
  return wrong;
}

/** Between 3 and 5 in the morning in India, once a night, whichever worker comes first. */
export async function recountDue(work: Work): Promise<boolean> {
  const due = await work((c) =>
    c.query<{ due: boolean }>(
      `select extract(hour from now() at time zone 'Asia/Kolkata') in (3, 4)
         and not exists (select from app.count_passes where name = 'recount' and passed_at > now() - interval '12 hours') as due`,
    ),
  );
  return due.rows[0]?.due === true;
}
