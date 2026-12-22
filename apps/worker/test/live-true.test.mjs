// VD-913.02, and the loop of VD-913 as it runs: the built worker measures while records and calls stream in, and at twenty random
// moments each figure of the page is what a count of the raw rows gives, and says how old it is.
import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import {
  feed,
  figuresOf,
  liveLab,
  look,
  onDuty,
  plantOrders,
  tell,
  WATCHER_KEY,
} from "../../../db/test/live-lab.ts";
import { askWatcher, passFor, startWatcher } from "../../../db/test/live-watcher.ts";
import { startWorker } from "../../../db/test/outbox-kit.ts";

const ROOM_GB = 2;
const lab = await liveLab("live_true", { WATCHER_KEY });
const { db, close } = lab;
after(close);
const staff = await onDuty(lab);
const known = async () => figuresOf(await look(lab, staff));
const VIEWERS = Array.from({ length: 3000 }, () => randomUUID());

/** A record of one of 3,000 viewers: some begin, some fail, some stand still. @param {number} play */
function record(play) {
  const own = { viewer: String(VIEWERS[randomInt(VIEWERS.length)]), play };
  const luck = randomInt(1000);
  if (luck < 15)
    return { ...own, watched: 0, start: null, outcome: /** @type {const} */ ("failed") };
  const start = luck < 300 ? randomInt(100, 4000) : null;
  return {
    ...own,
    start,
    watched: randomInt(1, 30_000),
    stall: luck % 20 === 0 ? randomInt(3000) : 0,
  };
}
/** What was true when: the size of the database and the money of the meter. @type {{at: number, bytes: number, spent: number}[]} */
const seen = [];
/** Four times a second: a hundred records, one more process that tells of its calls, a meter that goes on. @param {AbortSignal} end */
async function stream(end) {
  for (let play = 0; !end.aborted; play += 100) {
    await feed(
      db,
      Array.from({ length: 100 }, (_, i) => record(play + i)),
    );
    await tell(db, [randomInt(50, 90), randomInt(2), 100]);
    const [now] = await db.worker(
      `update app.spend_days set spent_paise = spent_paise + 7, at = date_trunc('milliseconds', now())
         returning (extract(epoch from at) * 1000)::float8 as at, (select sum(spent_paise)::int + 14 from app.spend_days) as spent, pg_database_size(current_database())::float8 as bytes`,
    );
    seen.push({
      at: Number(now?.at),
      bytes: Number(now?.bytes),
      spent: Number(now?.spent),
    });
    await wait(randomInt(150, 350));
  }
}

/** The value at this share of a sorted list. @param {number[]} sorted @param {number} share */
const pick = (sorted, share) => sorted[Math.ceil(share * sorted.length) - 1];
/** @typedef {"viewers" | "success" | "start_p50" | "start_p95" | "stalls"} Watched @type {Watched[]} */
const WATCHED = ["viewers", "success", "start_p50", "start_p95", "stalls"];
/** A figure of the minute before `cut`, counted here from its raw rows. Each figure has a moment of its own. @param {Watched} name @param {string} cut */
async function byHand(name, cut) {
  const rows = await db.admin(
    `select viewer_id, play::int, watched_ms::int, start_ms::int, stall_ms::int, outcome, (extract(epoch from happened) * 1e6)::float8 as happened
       from app.watch_events where at >= $1::timestamptz - interval '60 seconds' and at < $1`,
    [cut],
  );
  const watching = new Set(
    rows.filter((row) => Number(row.watched_ms) > 0).map((row) => row.viewer_id),
  );
  const tries = rows.filter((row) => row.start_ms !== null || row.outcome === "failed");
  const plays = Map.groupBy(tries, (row) => `${String(row.viewer_id)}:${String(row.play)}`);
  let [begun, watched, stopped] = [0, 0, 0];
  for (const records of plays.values()) {
    const last = records.toSorted((a, b) => Number(a.happened) - Number(b.happened)).at(-1);
    if (last?.outcome !== "failed") begun += 1;
  }
  for (const row of rows)
    [watched, stopped] = [watched + Number(row.watched_ms), stopped + Number(row.stall_ms)];
  const starts = tries.filter((row) => row.start_ms !== null).map((row) => Number(row.start_ms));
  const sorted = starts.toSorted((a, b) => a - b);
  const counted = {
    viewers: watching.size,
    success: (100 * begun) / plays.size,
    start_p50: pick(sorted, 0.5),
    start_p95: pick(sorted, 0.95),
    stalls: (100 * stopped) / (watched + stopped),
  };
  return counted[name];
}
/** The other figures, from what this test wrote down itself. @param {Map<string, Record<string, unknown>>} figures */
async function fromNotes(figures) {
  const cutOf = (/** @type {string} */ name) => String(figures.get(name)?.at);
  const [calls] = await db.admin(
    "select 100.0 * sum(errors) / sum(calls) as share from app.live_calls where slot >= $1::timestamptz - interval '60 seconds' and slot < $1",
    [cutOf("errors")],
  );
  const [orders] = await db.admin("select count(*) as n from app.legal_orders");
  const measured = Date.parse(cutOf("room")) + 5000; // the worker looks five seconds back
  const near = seen.toSorted((a, b) => Math.abs(a.at - measured) - Math.abs(b.at - measured))[0];
  const paid = seen.find((note) => note.at === Date.parse(cutOf("money")));
  return {
    errors: Number(calls?.share),
    queue: (Date.parse(cutOf("queue")) - WAITING.getTime()) / 1000,
    orders: Number(orders?.n),
    room: (100 * Number(near?.bytes)) / (ROOM_GB * 1024 ** 3),
    money: paid?.spent,
  };
}
/** The job that nobody takes has waited since then. */
const WAITING = new Date(Date.now() - 600_000);
async function plant() {
  await plantOrders(db);
  await db.admin(
    "insert into app.outbox_events (topic, subject_id, payload, op_key, run_after) values ('nobody.takes', gen_random_uuid(), '{}', 'live-true-1', $1)",
    [WAITING.toISOString()],
  );
  await db.worker(
    "insert into app.spend_days (day, item, spent_paise) select (now() at time zone 'Asia/Kolkata')::date, unnest(array['delivery', 'messages']), 100000",
  );
}
/** Reads the page and counts what it shows by hand. Answers how many numbers were compared. @param {string} moment */
async function compare(moment) {
  const figures = await known();
  const asked = Date.now();
  const right = Object.entries(await fromNotes(figures));
  for (const name of WATCHED) right.push([name, await byHand(name, String(figures.get(name)?.at))]);
  for (const [name, count] of right) {
    const { value, at } = figures.get(name) ?? {};
    const age = asked - Date.parse(String(at));
    assert.ok(age >= 0 && age < 60_000, `${name} is ${age} ms old at ${moment}`);
    const off = Math.abs(Number(value) - Number(count));
    const said = `${name} says ${String(value)} for ${String(count)} at ${moment}`;
    assert.ok(off <= Number(count) / 100, said);
  }
  return right.length;
}

test("at twenty random moments under a stream of records each figure is within 1% of the raw rows and never a minute old", async (t) => {
  await plant();
  const url = await startWatcher(t);
  const outside = { WATCHER_URL: url, WATCHER_KEY };
  const env = { DATABASE_ROOM_GB: String(ROOM_GB), ...outside };
  const worker = startWorker(t, db.urls.app_worker, env);
  const end = new AbortController();
  t.after(() => {
    end.abort();
  });
  const streaming = stream(end.signal);
  while (![...(await known()).values()].every(({ at }) => at !== null)) await wait(250);
  let compared = 0;
  for (let i = 1; i <= 20; i++) {
    await wait(randomInt(300, 3000));
    compared += await compare(`moment ${i}`);
  }
  assert.equal(compared, 20 * 10, "nine tiles, of which one says two times");
  const { picture } = (await askWatcher(url, passFor(60))).said;
  const age = Date.now() - Date.parse(String(picture?.now));
  assert.ok(age < 30_000, "the watcher has the newest picture");
  end.abort();
  await streaming;
  assert.equal(await worker.stop(), 0);
  assert.doesNotMatch(worker.out(), /live_reading_error/);
  const sql = "select from app.live_splits where way = 'all' and people > 1000";
  assert.ok((await db.admin(sql)).length > 0, "the worker split a closed minute");
});
