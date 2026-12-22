// VD-913.01, VD-913.03, VD-913.08: known numbers go in through the doors that write them, one measuring step runs, and the page's
// own answer gives them back. A silent source leaves its figure old and the others right.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, beforeEach, test } from "node:test";
import { feed, figuresOf, liveLab, look, onDuty, tell } from "../../../db/test/live-lab.ts";
import { measure } from "../dist/src/watch/live.js";

const lab = await liveLab("live_figures");
const { db, close } = lab;
after(close);
/** @type {string[]} */
const lines = [];
const keeper = {
  pool: db.workers,
  worker: "test-worker",
  /** @param {string} msg @param {object} [more] */
  log: (msg, more) => void lines.push(JSON.stringify({ msg, ...more })),
};
const ROOM_GB = 2;
const staff = await onDuty(lab);
/** One step for the minute that ended so many seconds ago. The moment comes back. */
async function step(ago = 0) {
  const sql = "select (now() - make_interval(secs => $1))::text as cut";
  const [row] = await db.admin(sql, [ago]);
  await measure(keeper, String(row?.cut), ROOM_GB);
  return String(row?.cut);
}
const figures = async () => figuresOf(await look(lab, staff));
const viewers = async () => Number((await figures()).get("viewers")?.value);
const clear = () =>
  db.admin("truncate app.watch_events, app.live_figures, app.live_calls, app.spend_days");
beforeEach(async () => {
  lines.length = 0;
  await clear();
});

/** 300 people watch, 1% of their time stopped. Of 200 tries 6 fail; 4 more fail at the first supplier and begin at the second. The
 * starts take 101 to 294 ms. */
function crowd() {
  const watching = { watched: 29_700, stall: 300 };
  /** @type {import("../../../db/test/live-lab.ts").Told} */
  const failed = { watched: 0, start: null, outcome: "failed" };
  const plays = Array.from({ length: 194 }, (_, i) => ({ viewer: randomUUID(), play: i }));
  return [
    ...plays.map((play, i) => ({ ...watching, ...play, start: 101 + i })),
    ...plays.slice(0, 4).map((play) => ({ ...failed, ...play, ms: Date.now() - 2000 })),
    ...Array.from({ length: 6 }, () => failed),
    ...Array.from({ length: 106 }, () => ({ ...watching, start: null })),
  ];
}
const CROWD = { viewers: 300, success: 97, start_p50: 197, start_p95: 285, stalls: 1 };

/** Two orders of an hour ago, seven jobs of which the oldest waits seven minutes, and two meters. */
async function plantOthers() {
  const reviewer = await db.staff("reviewer");
  const receivedAt = new Date(Date.now() - 3_600_000).toISOString();
  for (const { id } of [await db.drama(), await db.drama()])
    await db.as(reviewer.id, "select app.order_enter($1)", [{ kind: "drama", id, receivedAt }]);
  await db.admin(
    `insert into app.outbox_events (topic, subject_id, payload, op_key, run_after)
       select 'code.send', gen_random_uuid(), '{}', 'live-page-' || n, now() - make_interval(secs => 60 * n) from generate_series(1, 7) n`,
  );
  await db.worker(
    `insert into app.spend_days (day, item, spent_paise) select (now() at time zone 'Asia/Kolkata')::date, item, paise
       from (values ('delivery', 1234500), ('messages', 65500)) m (item, paise)`,
  );
}

test("nine known figures go in and nine come back", async () => {
  await feed(db, crowd());
  await tell(db, [5000, 15, 0]);
  await tell(db, [3000, 1, 0]);
  await plantOthers();
  const cut = await step();
  const all = await figures();
  const [raw] = await db.admin(
    `select pg_database_size(current_database())::float8 as bytes,
       (select count(*)::int from app.outbox_events where state = 'queued' and run_after < $1) as waiting`,
    [cut],
  );
  assert.deepEqual(lines, [], "every reading worked");
  assert.equal(all.size, 10, "nine figures, the start with its middle and its slow end");
  const exact = { ...CROWD, errors: 0.2, orders: 2, money: 1_300_000 };
  for (const [name, value] of Object.entries(exact))
    assert.equal(all.get(name)?.value, value, name);
  const basis = ["success", "start_p95", "stalls", "errors", "queue"].map((n) => all.get(n)?.basis);
  assert.deepEqual(basis, [200, 194, 8910, 8000, raw?.waiting], "of how many");
  const far = (/** @type {string} */ name, /** @type {number} */ value) =>
    Math.abs(Number(all.get(name)?.value) - value);
  assert.ok(far("queue", 420) < 2, "the oldest job waits seven minutes");
  assert.ok(far("room", (100 * Number(raw?.bytes)) / (ROOM_GB * 1024 ** 3)) < 0.1);
  for (const [name, { at }] of all)
    assert.ok(Date.now() - Date.parse(String(at)) < 20_000, `${name} says how old it is`);
});

const COLUMNS = `select string_agg(attname, ', ') as rest from pg_attribute
  where attrelid = 'app.watch_events'::regclass and attnum > 0 and not attisdropped and attname <> $1`;
/** Takes one column of the raw records away from the worker. @param {string} name */
async function without(name) {
  const [columns] = await db.admin(COLUMNS, [name]);
  await db.admin("revoke select on app.watch_events from app_worker");
  await db.admin(`grant select (${String(columns?.rest)}) on app.watch_events to app_worker`);
}
/** @param {string} name */
const column = (name) => ({
  off: () => without(name),
  on: () => db.admin("grant select on app.watch_events to app_worker"),
});
/** @param {string} thing */
const closed = (thing) => ({
  off: () => db.admin(`revoke ${thing} from public, app_worker`),
  on: () => db.admin(`grant ${thing} to app_worker`),
});
/** @param {string} sql */
const silent = (sql) => ({ off: () => db.admin(sql), on: () => db.admin("select 1") });
const LAST_MINUTE = "now() - interval '1 minute'";
/** Each source, the figures that hang on it, and how it dies: its table or column cannot be read, or it says nothing more. */
const SOURCES = [
  { names: ["viewers"], ...closed("select on app.watch_joins") },
  { names: ["success"], ...column("outcome") },
  {
    names: ["start_p50", "start_p95"],
    ...closed("execute on function percentile_disc(double precision[], anyelement)"),
  },
  { names: ["stalls"], ...column("stall_ms") },
  { names: ["errors"], ...silent(`delete from app.live_calls where slot > ${LAST_MINUTE}`) },
  { names: ["queue"], ...closed("select on app.outbox_events") },
  { names: ["orders"], ...closed("select on app.legal_orders") },
  { names: ["room"], ...closed("execute on function pg_database_size(name)") },
  {
    names: ["money"],
    ...silent(`update app.spend_days set at = ${LAST_MINUTE} - interval '30 seconds'`),
  },
];
/** All nine measured 90 seconds ago, and a new crowd for the step of now. */
async function ninetySecondsLater() {
  const back = "- interval '90 seconds'";
  await db.worker(
    `insert into app.spend_days (day, item, spent_paise, at) values ((now() at time zone 'Asia/Kolkata')::date, 'delivery', 500, now() ${back})`,
  );
  await Promise.all([feed(db, crowd()), tell(db, [1000, 10, 0])]);
  await db.admin(`update app.watch_events set at = at ${back}, happened = happened ${back}`);
  await db.admin(`update app.live_calls set slot = slot ${back}`);
  await step(90);
  await Promise.all([feed(db, crowd()), tell(db, [1000, 10, 0])]);
  await db.admin("update app.spend_days set at = now()");
}

test("each of nine sources is switched off in turn: its figure keeps the old moment, the other eight are right and new", async () => {
  assert.equal(SOURCES.length, 9);
  for (const { names, off, on } of SOURCES) {
    await clear();
    await ninetySecondsLater();
    await off();
    await step();
    await on();
    const all = await figures();
    const old = [...all].filter(([, f]) => Date.now() - Date.parse(String(f.at)) > 60_000);
    assert.deepEqual(
      old.map(([name]) => name),
      names,
    );
    for (const [name, value] of Object.entries({ ...CROWD, errors: 1, money: 500 }))
      assert.equal(all.get(name)?.value, value, `${name} without the source of ${names.join()}`);
  }
});

test("an empty night is zero, and a night in which records are lost or no API process speaks is unknown", async () => {
  const seen = async () => {
    await step();
    const all = await figures();
    return ["viewers", "success", "start_p95", "stalls"].map((name) =>
      all.get(name)?.at === null ? "unknown" : all.get(name)?.value,
    );
  };
  const unknown = Array.from({ length: 4 }, () => "unknown");
  assert.deepEqual(await seen(), unknown, "nobody speaks");
  await tell(db, [40, 0, 12]);
  assert.deepEqual(await seen(), unknown, "12 records were taken, none arrived");
  await db.admin("truncate app.live_calls");
  await tell(db, [40, 0, 0]);
  assert.deepEqual(await seen(), [0, null, null, null], "nobody watches, nobody pressed play");
});

/** 10,000 people whose phones tell of themselves every 30 seconds, each at a moment of its own. After `stop` 500 have paused, which
 * is told at once, and 500 have left without a word. @param {number} stop */
const evening = (stop) =>
  Array.from({ length: 10_000 }, (_, i) => {
    const [viewer, phase] = [randomUUID(), (i / 10_000) * 30];
    const goesOn = i % 20 === 1 ? [0] : [phase, phase + 30, phase + 60];
    const seconds = [phase - 30, ...(i % 20 === 0 ? [] : goesOn)];
    return seconds.map((at) => ({ viewer, ms: stop + at * 1000 }));
  }).flat();

test("10,000 people watch, 500 pause and 500 leave without a word: the count is right within 90 seconds", async () => {
  await feed(db, evening(Date.now() - 90_000));
  await db.admin("update app.watch_events set at = happened");
  await step(89);
  const before = await viewers();
  assert.ok(Math.abs(before - 10_000) <= 200, `${before} people before they stop`);
  await db.admin("truncate app.live_figures");
  // What stands on the page after 90 seconds was measured up to 25 seconds before: a step every 15 seconds that ends 5 before it, and
  // the page's own wait.
  for (const ago of [25, 0]) {
    await step(ago);
    const shown = await viewers();
    assert.ok(Math.abs(shown - 9000) <= 180, `${shown} of 9,000 people, measured ${ago} s before`);
  }
});

test("one person counts once: on two phones, and as a guest who signs in while he watches", async () => {
  const { id } = await db.person();
  const [guest, other] = [randomUUID(), randomUUID()];
  const both = [id, id, guest, other].map((viewer) => ({ viewer }));
  await feed(db, both);
  const sql = "insert into app.watch_joins (guest_id, account_id, joined_ms) values ($1, $2, $3)";
  await db.admin(sql, [guest, id, Date.now()]);
  await step();
  assert.equal(await viewers(), 2);
});
