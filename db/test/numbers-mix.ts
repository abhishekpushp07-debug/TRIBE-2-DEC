// A mixed run for VD-509.01: watch records, likes, saves, follows and comments of many people at once, with a ring of 200
// accounts on five phones. `differences` counts the rows again, by a statement of its own.
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
import { roll } from "../../apps/worker/dist/src/watch/rollup.js";
import { urls } from "../testdb.mjs";
import { counting, leaveOut, pick, publicCounts } from "./numbers-lab.ts";
import { beats, send } from "./numbers-watch.ts";
import { at, type Drama, word, type World } from "./social-world.ts";

/** Accounts with a public name. */
async function people(w: World, size: number): Promise<string[]> {
  const made = await w.admin.query<{ id: string }>(
    `with p as (insert into app.accounts (id) select gen_random_uuid() from generate_series(1, $1::int) returning id),
       e as (insert into app.session_epochs (actor_id, epoch) select id, 1 from p),
       n as (insert into app.channels (owner_id, name) select id, 'Viewer' from p) select id from p`,
    [size],
  );
  return made.rows.map((row) => row.id);
}
/** Signs accounts in: each on a phone of its own, or all on `phones` shared ones. */
const signIn = (w: World, ids: readonly string[], phones = 0) =>
  w.admin.query(
    `insert into app.sessions (account_id, generation, token_hash, device_hash, known_since, expires_at)
       select id, 1, sha256(uuid_send(gen_random_uuid())), sha256(convert_to(case when $2 = 0 then id::text else 'phone ' || n % $2 end, 'UTF8')),
         now() + n * interval '1 microsecond', now() + interval '1 day' from unnest($1::uuid[]) with ordinality x(id, n)`,
    [ids, phones],
  );

export interface Town {
  w: World;
  pool: pg.Pool;
  worker: pg.Pool;
  dramas: Drama[];
  owners: string[];
  people: string[];
  ring: string[];
}
export async function town(w: World, records: number): Promise<Town> {
  const { app_user, app_worker } = urls(w.name);
  const pool = new pg.Pool({ connectionString: app_user, max: 8 });
  const worker = new pg.Pool({ connectionString: app_worker, max: 2 });
  const [owners, dramas]: [string[], Drama[]] = [[], []];
  for (let n = 0; n < 20; n += 1) {
    const owner = await w.person();
    owners.push(owner.id);
    dramas.push(await w.drama(owner, 5));
  }
  const crowd = await people(w, Math.max(400, records / 50));
  await signIn(w, crowd);
  return { w, pool, worker, dramas, owners, people: crowd, ring: await people(w, 200) };
}
export async function leave({ pool, worker }: Town): Promise<void> {
  await Promise.all([pool.end(), worker.end()]);
}

/** One statement of the API's login for this person. */
async function as(pool: pg.Pool, me: string, [sql, ...values]: [string, ...unknown[]]) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(
      "select set_config('try.actor_id', $1, true), set_config('try.session_epoch', '1', true)",
      [me],
    );
    await c.query(sql, values);
    await c.query("commit");
  } catch (error) {
    await c.query("rollback");
    throw error;
  } finally {
    c.release();
  }
}
const PUT = `insert into app.marks as m (account_id, target_id, kind, alerts)
  select $1, t, k, case when k = 'follow' then 'all' end from unnest($2::uuid[], $3::text[]) x(t, k)
  on conflict (account_id, target_id, kind) do update set alerts = m.alerts where false`;
const REMOVE = `delete from app.marks where account_id = $1
  and (target_id, kind) in (select t, k from unnest($2::uuid[], $3::text[]) x(t, k))`;
const SAY = `insert into app.comments (id, episode_id, account_id, body, plain) values ($1, $2, $3, 'Nice!', ' nice ')`;
const WIPE = "update app.comments set state = 'deleted' where id = $1";
/** Some marks of one person, no two of them the same. */
function wishes(dramas: Drama[], count: number): [string, string][] {
  const wanted = new Map<string, [string, string]>();
  while (wanted.size < count) {
    const drama = pick(dramas);
    const [target, kind] = pick<[string, string]>([
      [pick(drama.episodes), "like"],
      [pick(dramas.slice(0, 1).flatMap(({ episodes }) => episodes)), "like"],
      [drama.id, pick(["like", "save", "follow"])],
      [drama.channel, "follow"],
    ]);
    wanted.set(target + kind, [target, kind]);
  }
  return [...wanted.values()].toSorted(([a], [b]) => (a < b ? -1 : 1));
}
/** What one person does: marks, some taken back, some set again, and two lines, of which he wipes one in five. */
async function act({ pool, dramas }: Town, me: string, marks: number): Promise<void> {
  const all = wishes(dramas, marks);
  for (const [sql, share] of [
    [PUT, 1],
    [REMOVE, 0.3],
    [PUT, 0.2],
  ] as const) {
    const some = all.filter(() => Math.random() < share);
    await as(pool, me, [sql, me, some.map(([target]) => target), some.map(([, kind]) => kind)]);
  }
  for (const line of [randomUUID(), randomUUID()]) {
    await as(pool, me, [SAY, line, pick(pick(dramas).episodes), me]);
    if (Math.random() < 0.2) await as(pool, me, [WIPE, line]);
  }
}

/** Counts all that arrived, as if its minute were over; the second pass meets the first half again and must add nothing. */
export async function rollUp({ w, worker }: Town): Promise<void> {
  await w.admin.query(
    "update app.watch_events set at = at - interval '2 minutes' where at > now() - interval '1 minute'",
  );
  await w.admin.query(
    "update app.watch_rolls set done_to = now() - interval '3 hours', span_s = 1800",
  );
  while (await roll(worker, "w-mix"));
}
/** Counts as the worker's loop does, until it is told to stop. */
function folding(w: World): () => Promise<void> {
  const run = { on: true };
  const done = (async () => {
    while (run.on) {
      await leaveOut(w);
      await counting.foldCounts(w.work);
      await sleep(50);
    }
  })();
  return async () => {
    run.on = false;
    await done;
  };
}
/** The whole run, while the worker folds as it always does. */
export async function live(t: Town, records: number): Promise<void> {
  const episodes = t.dramas.flatMap((drama) => drama.episodes);
  const owners = t.owners.map((id, n): [string, string] => [id, episodes[n * 5] ?? ""]);
  const all = beats({ episodes, viewers: t.people, owners }, Math.round(records * 0.7));
  const each = Math.round((records * 0.25) / (t.people.length + t.ring.length));
  const acting = async (some: readonly string[]) => {
    for (let n = 0; n < some.length; n += 8)
      await Promise.all(
        some.slice(n, n + 8).map((me) => act(t, me, Math.min(20, Math.max(6, each)))),
      );
  };
  const stop = folding(t.w);
  const half = Math.floor(all.length / 2);
  // The ring likes first and is on its five phones only then, so what it did is taken out again.
  await Promise.all([send(t.pool, all.slice(0, half)), acting(t.ring)]);
  await signIn(t.w, t.ring, 5);
  await Promise.all([rollUp(t), acting(t.people)]);
  await send(t.pool, all.slice(half));
  await acting(t.ring.slice(0, 40));
  await rollUp(t);
  await stop();
  await leaveOut(t.w);
}

// A view is a viewer who saw three seconds of an episode on one day, in his first ten plays, and is not its creator.
const ROWS = `with said as (select distinct on (viewer_id, episode_id, play, id) viewer_id as v, episode_id as e, play, happened, at, played_ms
      from app.watch_events order by viewer_id, episode_id, play, id, at),
    plays as (select v, e, play, (min(happened) at time zone 'Asia/Kolkata')::date as day, min(at) as came, sum(played_ms) as played from said group by 1, 2, 3),
    ranked as (select *, row_number() over (partition by v, e, day order by came, play) as nth from plays),
    seen as (select v, e, day from ranked where nth <= 10 group by 1, 2, 3 having sum(played) >= 3000)
  select t || ' views' as key, count(*)::int as n from seen s join app.episodes x on x.id = s.e join app.dramas d on d.id = x.drama_id,
      lateral (values (x.id), (d.id)) y(t) where s.v <> d.owner_id group by 1
  union all select target_id || ' ' || kind || 's', count(*)::int from app.marks
    where account_id not in (select account_id from app.left_out) group by 1
  union all select t || ' comments', count(*)::int from app.comments, lateral (values (episode_id), (drama_id)) y(t) where state = 'shown' group by 1`;
const NAMES = ["views", "likes", "saves", "follows", "comments"];

/** Every public number that is not the number of its rows; how many numbers were held against them, and the sum of the rows. */
export async function differences({
  w,
  dramas,
}: Town): Promise<{ wrong: string[]; numbers: number; total: number }> {
  const shown = new Map<string, number>();
  const ids = dramas.flatMap(({ id, channel, episodes }) => [id, channel, ...episodes]);
  for (let from = 0; from < ids.length; from += 40)
    for (const card of await publicCounts(w, ids.slice(from, from + 40)))
      for (const name of NAMES) shown.set(`${word(card, "id")} ${name}`, Number(at(card, name)));
  const { rows } = await w.admin.query<{ key: string; n: number }>(ROWS);
  const counted = new Map(rows.map(({ key, n }) => [key, n]));
  const wrong = [...new Set([...shown.keys(), ...counted.keys()])]
    .map((key) => ({ key, shown: shown.get(key) ?? 0, rows: counted.get(key) ?? 0 }))
    .filter((one) => one.shown !== one.rows)
    .map((one) => `${one.key}: ${one.shown} shown, ${one.rows} rows`);
  return { wrong, numbers: shown.size, total: rows.reduce((sum, { n }) => sum + n, 0) };
}
