// What the load tools share: a database of their own with people and episodes in it, and the processor time of a process.
import { randomInt, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadavg } from "node:os";
import pg from "pg";
import { seedAccount, seedDrama } from "@tribe/fixtures";
import { adminClient, cloneDb, urls } from "../../db/testdb.mjs";

const VIEWERS = 100_000;
/** Episodes of one drama. */
const EPISODES = 100;
export const ids = (n: number): string[] => Array.from({ length: n }, () => randomUUID());
export const round = (n: number, digits = 0): number => Number(n.toFixed(digits));
/** One line of numbers with the load of the machine beside them. */
export const print = (evidence: string, numbers: Record<string, number>): void => {
  const load = round(loadavg()[0] ?? 0, 1);
  console.log(JSON.stringify({ evidence, ...numbers, load }));
};

export interface Site {
  links: { app_user: string; app_worker: string };
  admin: pg.Client;
  viewer: () => string;
  episode: () => string;
  episodes: readonly string[];
  close: () => Promise<void>;
}
/** A database with released episodes, a partition for today, and 100,000 viewers, 10,000 of them paused. */
export async function open(released = 2_000): Promise<Site> {
  const { name, drop } = await cloneDb("load");
  const admin = await adminClient(name);
  const links = { app_user: urls(name).app_user, app_worker: urls(name).app_worker };
  const api = new pg.Pool({ connectionString: links.app_user, max: 1 });
  const owner = await seedAccount(api);
  await api.end();
  const episodes: string[] = [];
  while (episodes.length < released)
    episodes.push(
      ...(await seedDrama(admin, owner.id, { released: EPISODES })).episodes.map((e) => e.id),
    );
  const worker = new pg.Client({ connectionString: links.app_worker });
  await worker.connect();
  await worker.query("begin");
  await worker.query("select set_config('try.worker_id', 'load', true)");
  await worker.query("select app.watch_partition((now() at time zone 'Asia/Kolkata')::date)");
  await worker.query("commit");
  await worker.end();
  const viewers = ids(VIEWERS);
  await admin.query(
    "insert into app.watch_spans (viewer_id, kind, from_ms, until_ms) select v, 'pause', 0, 9223372036854775807 from unnest($1::uuid[]) v",
    [viewers.slice(0, VIEWERS / 10)],
  );
  await admin.query("analyze app.watch_spans, app.episodes, app.dramas, app.media_assets");
  const close = async () => {
    await admin.end();
    await drop();
  };
  const viewer = () => String(viewers[randomInt(VIEWERS)]);
  const episode = () => String(episodes[randomInt(episodes.length)]);
  return { links, admin, viewer, episode, episodes, close };
}

/** Processor seconds used so far by these processes: on a busy machine the clock on the wall says little. */
export function processor(pids: readonly number[]): number {
  const ticks = pids.map((pid) => {
    const fields = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1]?.split(" ") ?? [];
    return Number(fields[11]) + Number(fields[12]);
  });
  return ticks.reduce((a, b) => a + b, 0) / 100;
}
export async function backends(admin: pg.Client, login: string): Promise<number[]> {
  const { rows } = await admin.query<{ pid: number }>(
    "select pid from pg_stat_activity where datname = current_database() and usename = $1",
    [login],
  );
  return rows.map((r) => r.pid);
}
