// VD-503: the day partitions. Made 7 days ahead, dropped when nothing needs them, and an alert line when something is wrong.
import { randomInt } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { Pool, PoolClient } from "pg";
import { asWorker } from "./tx";

export type Log = (msg: string, fields?: Record<string, unknown>) => void;
export interface Keeper {
  pool: Pool;
  worker: string;
  log: Log;
}

const TODAY = "(now() at time zone 'Asia/Kolkata')::date";
const RESTS = ["watch_events", "watch_signals", "watch_cards", "watch_viewers", "passes"]
  .map((name) => `select day from app.${name}_rest`)
  .join(" union all ");

async function rowsOf<T extends object>(
  { pool, worker }: Keeper,
  sql: string,
  values: unknown[] = [],
): Promise<T[]> {
  return asWorker(pool, worker, async (c: PoolClient) => (await c.query<T>(sql, values)).rows);
}

/** Today and 7 days on, and every past day whose rows wait in a default partition. */
async function make(keeper: Keeper): Promise<void> {
  const days = await rowsOf<{ day: string }>(
    keeper,
    `select (${TODAY} + n)::text as day from generate_series(0, 7) n
     union select distinct day::text from (${RESTS}) r where day between ${TODAY} - 9 and ${TODAY} + 8 order by day`,
  );
  for (const { day } of days) await rowsOf(keeper, "select app.watch_partition($1::date)", [day]);
}

const codeOf = (error: unknown) =>
  error instanceof Error && "code" in error ? String(error.code) : "";
type Dropped = "dropped" | "open" | "busy";
async function drop(keeper: Keeper, name: string, day: string): Promise<Dropped> {
  for (let i = 0; i < 100; i++) {
    try {
      await rowsOf(keeper, "select app.watch_drop($1, $2::date)", [name, day]);
      return "dropped";
    } catch (error) {
      if (codeOf(error) === "55000") return "open";
      if (codeOf(error) !== "55P03") throw error; // 55P03: writers were in the way, a quiet moment comes
    }
    await sleep(randomInt(20, 100));
  }
  return "busy";
}
async function clear(keeper: Keeper): Promise<void> {
  const old = await rowsOf<{ name: string; day: string; due: boolean }>(
    keeper,
    `select name, day::text, day < ${TODAY} - case name when 'watch_viewers' then 8 when 'passes' then 1 else 3 end as due from app.watch_days() where day < ${TODAY} order by day, name`,
  );
  for (const { name, day } of old.filter((x) => x.due)) {
    const result = await drop(keeper, name, day);
    // Kept because it is not counted yet: nothing is lost, but somebody has to look why the rollup is behind.
    keeper.log(result === "dropped" ? "watch_day_dropped" : `watch_day_${result}`, {
      table: name,
      day,
    });
  }
}

/** A row in a default partition means a day was missing and could not be made: name the day and the way out. */
async function alarm(keeper: Keeper): Promise<void> {
  const [rest] = await rowsOf<{ rows: number; day: string | null }>(
    keeper,
    `select count(*)::int as rows, min(day)::text as day from (${RESTS}) r`,
  );
  if (typeof rest?.day === "string")
    keeper.log("watch_rest_holds", {
      rows: rest.rows,
      day: rest.day,
      fix: `select app.watch_partition('${rest.day}')`,
    });
}

// Phones keep records for 7 days, a ticket brings a guest back for 90; after that a span or a join matters to nobody.
const SWEEP = [
  "delete from app.watch_spans where until_ms < (extract(epoch from now() - interval '32 days') * 1000)::bigint",
  "delete from app.watch_joins where joined_ms < (extract(epoch from now() - interval '100 days') * 1000)::bigint",
  "delete from app.episodes_gone where at < now() - interval '1 day'",
  "delete from app.play_places where until < now() - interval '1 day'",
];

export async function keepDays(keeper: Keeper): Promise<void> {
  await make(keeper);
  await alarm(keeper);
  await clear(keeper);
  for (const sql of SWEEP) await rowsOf(keeper, sql);
}
