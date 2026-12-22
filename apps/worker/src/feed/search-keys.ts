// VD-414.12 (plan 07): the search rows after a new key rule, and the rows that are missing. The triggers of 0043 keep every row
// right from then on, so this only catches up, and from wherever a stopped run ended.
import { setTimeout as sleep } from "node:timers/promises";
import type { PoolClient } from "pg";
import { type Desk, inWorker } from "./tx";

const PAGE = 2_000;
/** A step takes as many rows as were done in this time before, so that nobody who edits one of them waits for long. */
const STEP_MS = 20;
const MOST = 50;
const PAUSE_MS = 5;
/** The API knows a new rule 10 s after its migration. A row under a rule it does not know would not be found. */
export const SETTLE_MS = 15_000;
const RULE = "select app.search_rule() as written";
/** One look at the rule for each run of a loop: a rule seen for the first time waits for the next run, SETTLE_MS or more later. */
export function rewriteLater(desk: Desk): (signal: AbortSignal) => Promise<number> {
  let known = 0;
  return async (signal) => {
    const rule = await inWorker(desk, (client) => count(client, RULE));
    const fresh = rule !== known;
    known = rule;
    return fresh ? 0 : rewriteKeys(desk, { signal });
  };
}

interface Run {
  readonly signal?: AbortSignal;
  /** Told after each transaction how long it held its rows. */
  readonly step?: (ms: number) => void;
}
type Write = (client: PoolClient, rows: number) => Promise<number>;
const stopped = (signal: AbortSignal | undefined): boolean => signal?.aborted === true;

const count = async (client: PoolClient, sql: string, values: readonly unknown[] = []) => {
  const { rows } = await client.query<{ written: number }>(sql, [...values]);
  return rows[0]?.written ?? 0;
};
// The rows are free as soon as they are written, not when the disk says so: a step that a crash undoes is done again.
const SOON = "set_config('synchronous_commit', 'off', true)";
const OLD_DRAMAS = `select ${SOON}, app.search_write(array(select drama_id from app.search_dramas
  where rule < app.search_rule() order by drama_id limit $1)) as written`;
const OLD_CHANNELS = `select ${SOON}, app.search_write_channels(array(select channel_id from app.search_channels
  where rule < app.search_rule() order by channel_id limit $1)) as written`;

/** Repeats one small transaction until it finds nothing more to do. */
async function until(desk: Desk, write: Write, { signal, step }: Run): Promise<number> {
  let written = 0;
  let size = 1;
  while (!stopped(signal)) {
    const start = performance.now();
    const now = await inWorker(desk, (client) => write(client, size));
    const ms = performance.now() - start;
    step?.(ms);
    if (now === 0) break;
    written += now;
    size = Math.max(1, Math.min(MOST, 2 * size, Math.round((size * STEP_MS) / ms)));
    await sleep(PAUSE_MS);
  }
  return written;
}

/** Writes every row of an older rule anew, and answers how many it wrote. */
export async function rewriteKeys(desk: Desk, run: Run = {}): Promise<number> {
  const rewrite = (sql: string) => until(desk, (client, rows) => count(client, sql, [rows]), run);
  return (await rewrite(OLD_CHANNELS)) + (await rewrite(OLD_DRAMAS));
}

/** One page of ids after $1, and those of them that should have a row and have none. */
const MISSING = {
  dramas: `with page as (select id, state = 'published' and not held and listed and rating is not null as open from app.dramas where id > $1 order by id limit ${PAGE})
    select (select array_agg(id order by id) from page) as page, array(select p.id from page p
      where p.open and not exists (select from app.search_dramas s where s.drama_id = p.id)) as missing`,
  channels: `with page as (select id, state = 'active' and not held as open from app.channels where id > $1 order by id limit ${PAGE})
    select (select array_agg(id order by id) from page) as page, array(select p.id from page p
      where p.open and not exists (select from app.search_channels s where s.channel_id = p.id)) as missing`,
};
const WRITE = {
  dramas: `select ${SOON}, app.search_write($1) as written`,
  channels: `select ${SOON}, app.search_write_channels($1) as written`,
};
const FIRST = "00000000-0000-0000-0000-000000000000";
interface Page {
  page: string[] | null;
  missing: string[];
}
type Kind = "dramas" | "channels";
async function pageAfter(desk: Desk, kind: Kind, after: string): Promise<Page> {
  const found = await inWorker(desk, (client) => client.query<Page>(MISSING[kind], [after]));
  return found.rows[0] ?? { page: null, missing: [] };
}
async function fill(desk: Desk, kind: Kind, run: Run): Promise<number> {
  let written = 0;
  let after = FIRST;
  while (after !== "" && !stopped(run.signal)) {
    const { page, missing } = await pageAfter(desk, kind, after);
    const next: Write = (client, rows) => count(client, WRITE[kind], [missing.splice(0, rows)]);
    while (missing.length > 0 && !stopped(run.signal)) written += await until(desk, next, run);
    after = page?.at(-1) ?? "";
    await sleep(PAUSE_MS);
  }
  return written;
}

/** Goes once through every drama and channel: those that were public before 0043 get their row here. */
export async function fillMissing(desk: Desk, run: Run = {}): Promise<number> {
  return (await fill(desk, "channels", run)) + (await fill(desk, "dramas", run));
}
