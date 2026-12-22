// The honest rates of the watch batch and of the rollup, each measured alone, with the machine's load beside it.
//   node scripts/drama/watch-load.ts db <seconds> <connections> <rows a batch>   app.beacons() without the API
//   node scripts/drama/watch-load.ts roll <rows> <workers> <episodes>             one minute of raw rows, over so many episodes,
//                                                                                 counted, and then walked
//   node scripts/drama/watch-load.ts ticket <checks>                             a viewer ticket looked at in memory, on one core
// API and worker must be built. It works in a database of its own and drops it. 1 in 10 viewers has history paused.
import { randomInt } from "node:crypto";
import pg from "pg";
import { ticketDesk } from "../../apps/api/dist/src/drama/watch/ticket.js";
import { roll as step } from "../../apps/worker/dist/src/watch/rollup.js";
import { walk } from "../../apps/worker/dist/src/watch/walk.js";
import { backends, ids, open, print, processor, round, type Site } from "./load-site.ts";

const array = (values: readonly (string | number)[]) => `{${values.join(",")}}`;

const rawBytes = async (admin: pg.Client): Promise<number> => {
  const { rows } = await admin.query<{ bytes: number }>(
    "select sum(pg_table_size(inhrelid))::float8 / nullif((select count(*) from app.watch_events), 0) as bytes from pg_inherits where inhparent = 'app.watch_events'::regclass",
  );
  return round(rows[0]?.bytes ?? 0);
};

const TYPES =
  "uuid,uuid,uuid,bigint,bigint,integer,integer,integer,integer,integer,integer,smallint,smallint,text,text,text,text,text,text,text,text,text,boolean";
const SEND = `select app.beacons(${TYPES.split(",")
  .map((type, i) => `$${i + 1}::${type}[]`)
  .join(", ")})`;
/** The 23 columns of a batch as the API writes them: every field filled, the rare ones as often as in life. */
function batch(site: Site, n: number): string[] {
  const now = Date.now();
  const each = (value: () => string | number) => array(Array.from({ length: n }, value));
  const sometimes = (part: number, value: string | number) => () =>
    Math.random() < part ? value : "NULL";
  const same = ["feed", "share", "playing"].map((v) => each(() => v));
  const call = ["UP", "1.4.0", "4g", "mid", "cloudfront"].map((v) => each(() => v));
  const [real, none] = [each(() => 30_000), each(() => 0)];
  const ago = () => now - randomInt(60_000);
  const [play, place] = [() => randomInt(2 ** 47), () => randomInt(90_000)];
  const who = [each(site.viewer), each(site.episode), array(ids(n)), each(ago), each(play)];
  const times = [real, real, none, each(place), each(sometimes(0.3, 400)), none];
  const share = each(sometimes(0.05, "Ab3dEf7h"));
  return [
    ...who,
    ...times,
    each(() => 540),
    each(sometimes(0.5, 1)),
    ...same,
    share,
    ...call,
    each(() => "true"),
  ];
}

async function database([seconds = 10, connections = 2, size = 1000]: number[]): Promise<void> {
  const site = await open();
  const pool = new pg.Pool({ connectionString: site.links.app_user, max: connections });
  const batches = Array.from({ length: 40 }, () => batch(site, size));
  await Promise.all(Array.from({ length: connections }, () => pool.query("select pg_sleep(0.2)")));
  const pids = await backends(site.admin, "app_user");
  const before = processor(pids);
  const from = performance.now();
  const done = { rows: 0 };
  const one = async () => {
    while (performance.now() < from + seconds * 1000) {
      const values = [...(batches[randomInt(batches.length)] ?? [])];
      values[2] = array(ids(size));
      await pool.query({ name: "beacons", text: SEND, values });
      done.rows += size;
    }
  };
  await Promise.all(Array.from({ length: connections }, one));
  const took = (performance.now() - from) / 1000;
  print("VD-501.15 database alone", {
    connections,
    rows_a_batch: size,
    rows_per_second: round(done.rows / took),
    processor_us_per_row: round(((processor(pids) - before) * 1e6) / done.rows, 1),
    bytes_per_raw_row: await rawBytes(site.admin),
  });
  await pool.end();
  await site.close();
}

/** One minute of a busy evening: every viewer two records of the same play, 30 seconds each. */
const MINUTE = `
insert into app.watch_events (day, happened, at, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, start_ms, stall_ms, quality, source, first, outcome, share, cover, region)
  select (at at time zone 'Asia/Kolkata')::date, at, at, gen_random_uuid(), viewer, episode, play, 30000, 30000, 0, (1 + half) * 30000, case half when 0 then 400 end, 0,
    540, 'feed', 'share', 'playing', case when play % 20 = 0 then 'Ab3dEf7h' end, 1, (array['UP', 'MH', 'BR', 'RJ'])[1 + play % 4]
  from (select n as play, gen_random_uuid() as viewer, $2::uuid[] as list from generate_series(1, $1::int / 2) n) v,
    lateral (select list[1 + play % cardinality(list)] as episode) e, generate_series(0, 1) as half,
    lateral (select date_trunc('minute', now()) - interval '3 minutes' + half * interval '30 seconds' + random() * interval '29 seconds' as at) t`;
/** The walk begins ten minutes before the first of these rows and takes them all in one step. */
const BEFORE =
  "update app.walk_rolls set span_s = 3600, done_to = (select min(at) from app.watch_events) - interval '10 minutes'";
async function roll([rows = 400_000, workers = 1, episodes = 2_000]: number[]): Promise<void> {
  const site = await open(episodes);
  await site.admin.query(MINUTE, [rows, site.episodes]);
  await site.admin.query("analyze app.watch_events");
  await site.admin.query(
    "update app.watch_rolls set done_to = (select date_trunc('minute', min(at)) from app.watch_events)",
  );
  const pool = new pg.Pool({ connectionString: site.links.app_worker, max: workers });
  await Promise.all(Array.from({ length: workers }, () => pool.query("select pg_sleep(0.2)")));
  const pids = await backends(site.admin, "app_worker");
  /** Takes one kind of step in every worker until nothing is left, and says what a row cost. */
  const all = async (evidence: string, one: typeof step): Promise<void> => {
    const before = processor(pids);
    const from = performance.now();
    const work = async (id: string) => {
      let more = true;
      while (more) more = await one(pool, id);
    };
    await Promise.all(Array.from({ length: workers }, (_, i) => work(`w-${i}`)));
    const took = (performance.now() - from) / 1000;
    print(evidence, {
      rows,
      workers,
      episodes,
      seconds: round(took, 1),
      rows_per_second: round(rows / took),
      processor_us_per_row: round(((processor(pids) - before) * 1e6) / rows, 1),
    });
  };
  await all("VD-502 rollup", step);
  await site.admin.query(BEFORE);
  await all("VD-612 walk", walk);
  const counted = await site.admin.query<{ starts: number; people: number }>(
    "select (select sum(starts)::int from app.episode_days) as starts, (select count(*)::int from app.walkers) as people",
  );
  // A rate of rows that were not counted says nothing. Every viewer of this minute has one play.
  const { starts, people } = counted.rows[0] ?? {};
  if (starts !== rows / 2 || people !== rows / 2) throw new Error("not every start was counted");
  await pool.end();
  await site.close();
}

function tickets([checks = 1_000_000]: number[]): Promise<void> {
  const desk = ticketDesk("a key of 32 letters for this run.");
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const all = Array.from(ids(1000), (viewer) =>
    desk.make({ viewer, member: false, grown: false, beacons: 8000, expires }),
  );
  const [from, used] = [performance.now(), process.cpuUsage()];
  let good = 0;
  for (let i = 0; i < checks; i++) if (desk.live(all[i % 1000] ?? "")) good++;
  const took = (performance.now() - from) / 1000;
  const { user, system } = process.cpuUsage(used);
  if (good !== checks) throw new Error("a good ticket was refused");
  print("VD-311.01 ticket checks, one core, no database", {
    checks,
    checks_per_second: round(checks / took),
    processor_us_per_check: round((user + system) / checks, 2),
  });
  return Promise.resolve();
}

const [mode = "", ...values] = process.argv.slice(2);
const modes: Record<string, (values: number[]) => Promise<void>> = {
  db: database,
  roll,
  ticket: tickets,
};
const run = modes[mode];
if (!run) throw new Error("say db, roll or ticket");
await run(values.map(Number));
