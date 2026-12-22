// VD-913.04, VD-913.05, VD-913.07: a closed minute split seven ways and inside each value, against a count by hand; no group under
// ten people is written anywhere; and what is kept for how long.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, beforeEach, test } from "node:test";
import { feed, guestTicket, liveLab, onDuty, spread } from "../../../db/test/live-lab.ts";
import { rowsOf } from "../../../db/test/safety-kit.ts";
import { keepLive, splitMinute } from "../dist/src/watch/live-splits.js";

const lab = await liveLab("live_splits");
const { db, api, call, close } = lab;
after(close);
const log = () => {
  throw new Error("nothing is logged here");
};
const keeper = { pool: db.workers, worker: "test-worker", log };
const staff = await onDuty(lab);
beforeEach(() => db.admin("truncate app.watch_events, app.live_splits, app.live_figures"));

/** Puts everything that has arrived into the last closed minute and splits that minute. */
async function split() {
  const inside = "date_trunc('minute', now() - interval '5 seconds') - interval '30 seconds'";
  await db.admin(`update app.watch_events set at = ${inside}, happened = ${inside}`);
  assert.equal(await splitMinute(keeper), true);
}
/** The rows staff see, for everybody or inside one value. */
const splits = async (inside = "") => {
  const path = `GET /staff/live/splits?inside=${encodeURIComponent(inside)}`;
  return rowsOf((await call(path, null, staff)).body.rows);
};
/** Half of those with version 1.4.2 on Vi. @param {number} i */
const broken = (i) => [26, 30, 34].includes(i % 72);
/** @typedef {import("../../../db/test/live-lab.ts").Told & {names: Record<string, string>}} Someone */
/** @param {Someone[]} crowd @param {(told: Someone) => boolean} which */
const count = (crowd, which) => crowd.filter(which).length;
/** @param {Someone} told */
const failed = (told) => told.outcome === "failed";

/** 2,160 people, a third of them with one drama and the rest with another. */
async function twoDramas() {
  const [one, two] = [await db.drama(), await db.drama()];
  return spread(2160, broken).map((told, i) => {
    const { id, episodes } = i % 3 === 0 ? one : two;
    return { ...told, episode: String(episodes[0]), names: { ...told.names, drama: id } };
  });
}
test("every split equals a count by hand, and the inner split of one operator names the app version", async () => {
  const crowd = await twoDramas();
  await feed(db, crowd);
  await split();
  const rows = await splits();
  const begun = 2160 - 90;
  const whole = rows.find((row) => row.way === "all");
  const { people, tries, starts, slow, watched_ms, stall_ms } = whole ?? {};
  assert.deepEqual([people, tries, whole?.failed, starts], [2160, 2160, 90, begun]);
  assert.equal(
    slow,
    count(crowd, (told) => told.start === 2500),
  );
  assert.deepEqual(
    [watched_ms, stall_ms],
    [begun * 29_000, 1000 * count(crowd, (told) => told.stall === 1000)],
  );
  const named = rows.filter(({ way }) => way !== "all");
  assert.equal(named.length, 4 + 3 + 3 + 5 + 2 + 3 + 2);
  for (const row of named) {
    const same = crowd.filter(({ names }) => names[String(row.way)] === row.value);
    assert.ok(same.length > 0, String(row.value));
    assert.deepEqual(
      [row.people, row.failed],
      [same.length, count(same, failed)],
      String(row.value),
    );
  }
  const apps = (await splits("carrier:vi")).filter(({ way }) => way === "app");
  const inner = apps.map((row) => [row.value, row.tries, row.failed].join()).sort();
  assert.deepEqual(inner, ["1.3.9,180,0", "1.4.0,180,0", "1.4.1,180,0", "1.4.2,180,90"]);
  assert.equal(
    rows.find(({ way }) => way === "drama")?.title,
    "T",
    "a drama is shown by its title",
  );
});

test("a group of fewer than ten people is written nowhere, and what is left over never gives it away", async () => {
  await feed(db, [
    ...spread(400, () => false),
    ...Array.from({ length: 9 }, () => ({ app: "9.9.9", region: "SK", net: "2g:bsnl" })),
    ...Array.from({ length: 11 }, () => ({ app: "8.8.8" })),
  ]);
  await split();
  const written = await db.admin("select inside, way, value, people from app.live_splits");
  assert.ok(written.length > 100);
  assert.deepEqual(
    written.filter((row) => Number(row.people) < 10),
    [],
  );
  // Eleven people stand behind 8.8.8, but with it the nine others would be what is missing from the whole: both stand together.
  const text = JSON.stringify(written);
  for (const few of ["9.9.9", "SK", "2g", "bsnl", "8.8.8"]) assert.ok(!text.includes(few), few);
  const outer = written.filter((row) => row.inside === "" && row.way !== "all");
  const rest = outer.find((row) => row.way === "app" && row.value === "other");
  assert.equal(rest?.people, 20);
  const sums = Map.groupBy(outer, (row) => row.way);
  for (const [way, rows] of sums) {
    let sum = 0;
    for (const row of rows) sum += Number(row.people);
    assert.ok(sum === 420 || sum <= 410, `${String(way)}: ${sum} of 420 are named`);
  }
  await db.admin("truncate app.watch_events, app.live_splits");
  await feed(
    db,
    Array.from({ length: 9 }, () => ({})),
  );
  await split();
  const few = await db.admin("select way, people from app.live_splits");
  assert.deepEqual(few, [{ way: "all", people: 9 }], "nine people in all: no split at all");
});

test("a large crowd is read from a sample of its people and the sums stay right", async () => {
  await db.admin(
    "insert into app.live_figures (figure, minute, value, at) values ('viewers', date_trunc('minute', now()), 200000, now())",
  );
  await feed(db, spread(12_000, broken));
  await split();
  const rows = await splits();
  const far = (/** @type {string} */ value, /** @type {number} */ people) =>
    Math.abs(Number(rows.find((row) => row.value === value)?.people) - people) / people;
  assert.ok(far("all", 12_000) < 0.1, "12,000 people from a quarter of them");
  assert.ok(far("vi", 4000) < 0.15, "4,000 of them on Vi");
});

/** Sends 20 records in one call as a new guest, and gives back what was stored. @param {Record<string, string>} edge */
async function sent(edge) {
  const [viewer, now] = [randomUUID(), Date.now()];
  const [drama] = await db.admin("select id from app.episodes limit 1");
  const time = { at: now, watched: 3000, played: 3000, from: 0, to: 3000, start: 300, stall: 0 };
  const said = { quality: 540, source: "feed", first: "feed", outcome: "playing", ...time };
  const one = { ...said, episode: drama?.id };
  const beacons = Array.from({ length: 20 }, (_, play) => ({ ...one, id: randomUUID(), play }));
  const setting = { app: "1.4.2", net: "4g", phone: "low", supplier: "bunny" };
  const answer = await fetch(`${api.url}/api/v1/viewer/beacons`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-viewer-ticket": guestTicket(viewer),
      ...edge,
    },
    body: JSON.stringify({ sent: now, ...setting, beacons }),
  });
  assert.equal(answer.status, 200);
  const sql = `select app, net, phone, supplier, region, carrier, count(*)::int as n from app.watch_events
    where viewer_id = $1 group by 1, 2, 3, 4, 5, 6`;
  return { setting, stored: await db.admin(sql, [viewer]) };
}
test("one call of a phone puts its version, network, operator, state, class and supplier on every record", async () => {
  await db.drama();
  const country = "cloudfront-viewer-country";
  const india = { [country]: "IN", [`${country}-region`]: "MH" };
  const operators = { 38266: "vi", 55836: "jio", 45609: "airtel", 9829: "bsnl", 15169: "other" };
  for (const [number, carrier] of Object.entries(operators)) {
    const { setting, stored } = await sent({ ...india, "cloudfront-viewer-asn": number });
    assert.deepEqual(stored, [{ ...setting, region: "MH", carrier, n: 20 }]);
  }
  const strange = await sent({ ...india, "cloudfront-viewer-asn": "constructor" });
  assert.deepEqual(strange.stored, [{ ...strange.setting, region: "MH", carrier: null, n: 20 }]);
  const { setting, stored } = await sent({});
  assert.deepEqual(
    stored,
    [{ ...setting, region: "unknown", carrier: null, n: 20 }],
    "no edge in front",
  );
});

const YESTERDAY = "(now() at time zone 'Asia/Kolkata')::date - 1";
test("minutes stay 14 days, inner splits two hours, days a year, and the day that ended is added up once", async () => {
  await db.admin(
    `insert into app.live_splits select date_trunc('minute', now()) - make_interval(mins => m), i, 'app', '1.4.0', 100 + m % 7, 10, 1, 9, 2, 1000, 10
       from generate_series(0, 60 * 24 * 16, 30) m, unnest(array['', 'net:4g']) i where i = '' or m < 60 * 24`,
  );
  await db.admin(
    "insert into app.live_days select current_date - n, 'all', 'all', 1, 1, 1, 1, 1, 1, 1 from generate_series(360, 370) n",
  );
  await db.admin(
    "insert into app.live_figures select 'viewers', date_trunc('minute', now()) - make_interval(days => n), 1, 1, now() from generate_series(10, 20) n",
  );
  const day = "max(people)::int as people, sum(tries)::int as tries, sum(failed)::int as failed";
  const before = await db.admin(
    `select ${day} from app.live_splits where inside = '' and (minute at time zone 'Asia/Kolkata')::date = ${YESTERDAY}`,
  );
  await keepLive(keeper);
  await keepLive(keeper);
  const added = await db.admin(
    `select ${day} from app.live_days where way = 'app' and day = ${YESTERDAY}`,
  );
  assert.deepEqual([added, before[0]?.tries], [before, 480], "added up once");
  const [kept] = await db.admin(
    `select (select count(*)::int from app.live_splits where inside <> '') <= 5 as inner_rows, (select count(*)::int from app.live_figures) <= 5 as figures,
       (select min(minute) > now() - interval '14 days 1 minute' from app.live_splits) as minutes, (select min(day) > current_date - 368 from app.live_days) as days`,
  );
  assert.deepEqual(kept, { inner_rows: true, figures: true, minutes: true, days: true });
});
