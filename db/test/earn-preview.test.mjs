// VD-622.01, .03, .04, .06: what a drama might earn: people who wanted its locked episodes, times a price, times a stated share.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY, HOUR, admin, rowOf, uuid } from "./drama-lab.ts";
import { clockTime, count, creator, dayOf, get, released } from "./compare-lab.ts";

/** These people want its locked episodes: each tells it so many times, in each of these ways.
 * @param {string} drama @param {string[]} people @param {string[]} ways */
const want = (drama, people, ways) =>
  admin.query(
    `insert into app.watch_signals (day, happened, at, id, viewer_id, drama_id, kind)
     select ($4::timestamptz at time zone 'Asia/Kolkata')::date, $4::timestamptz - interval '5 minutes', $4, gen_random_uuid(), v, $1, k from unnest($2::uuid[]) v, unnest($3::text[]) k`,
    [drama, people, ways, new Date(Date.now() - HOUR)],
  );
const crowd = (/** @type {number} */ n) => Array.from({ length: n }, () => uuid());
/** A drama that so many people wanted on one counted day. @param {number} people */
async function wanted(people) {
  const drama = await released(clockTime(30, "20:00"));
  await admin.query(
    "insert into app.day_counts (day, drama_id, kind, n, viewers) values ($1, $2, 'wall_tapped', $3, $3)",
    [dayOf(Date.now() - 2 * DAY), drama.id, people],
  );
  return drama.id;
}
/** @param {string} drama @param {string} [query] */
const earnings = (drama, query = "") => get(`dramas/${drama}/earnings?${query}`);

test("VD-622.01 1,000 people who wanted the locked episodes, Rs 49 and 5 of 100: Rs 2,450 before fees and tax", async () => {
  const drama = await released(clockTime(30, "20:00"));
  await want(drama.id, crowd(1000), ["wall_tapped", "wall_tapped", "tell_me", "wall_seen"]);
  await want(drama.id, [creator.id], ["wall_tapped"]);
  await count();
  const { status, body } = await earnings(drama.id, "price=49");
  assert.equal(status, 200, JSON.stringify(body));
  const { counted_to, ...said } = body;
  assert.ok(Date.parse(counted_to) > Date.now() - HOUR);
  assert.deepEqual(said, {
    label: "preview_not_money_owed",
    state: "number",
    people: { from: 1000, to: 1000 },
    price: { rupees: 49, since: null },
    share: { percent: 5, source: "own_assumption", since: "2026-12-22" },
    before_fees_and_tax: { from: 2450, to: 2450 },
  });
});

test("VD-622.01 no plan yet and no price in the question: it asks for one and names no number", async () => {
  const { status, body } = await earnings(await wanted(1000));
  assert.equal(status, 200, JSON.stringify(body));
  assert.deepEqual(
    [body.state, body.price, body.before_fees_and_tax],
    ["price_missing", null, null],
  );
});

/** All that the answer says about a drama that so many people wanted, but for the time. @param {number} people @param {string} query */
async function saidOf(people, query) {
  const { body } = await earnings(await wanted(people), query);
  return Object.fromEntries(Object.entries(body).filter(([name]) => name !== "counted_to"));
}
test("VD-622.04 0, 20, 99 and 100 people: too early, too early, a range, a number; no answer holds a hidden single number", async () => {
  const asked = "price=49";
  for (const query of [asked, ""]) {
    const [none, fifty] = [await saidOf(0, query), await saidOf(50, query)];
    for (const people of [20, 49]) assert.deepEqual(await saidOf(people, query), none);
    assert.deepEqual(await saidOf(99, query), fifty, "50 and 99 people: no sign of a difference");
  }
  /** @type {[number, string, object, object | null][]} */
  const states = [
    [20, "too_early", { from: 0, to: 49 }, null],
    [99, "range", { from: 50, to: 99 }, { from: 122, to: 242 }],
    [100, "number", { from: 100, to: 100 }, { from: 245, to: 245 }],
  ];
  for (const [people, state, band, rupees] of states) {
    const said = await saidOf(people, asked);
    assert.deepEqual([said.state, said.people, said.before_fees_and_tax], [state, band, rupees]);
  }
});

test("VD-622.03 ten sets of people, price and share equal the hand calculation to the rupee", async () => {
  /** @type {[number, number, number, number][]} */
  const byHand = [
    [1000, 49, 5, 2450],
    [100, 1, 1, 1],
    [100, 99, 0.5, 49],
    [333, 29, 3.3, 318],
    [12_345, 149, 4.7, 86_452],
    [150, 2000, 100, 300_000],
    [1001, 49, 0.1, 49],
    [777, 77, 7.7, 4606],
    [250_000, 99, 2.5, 618_750],
    [101, 199, 10, 2009],
  ];
  for (const [people, price, share, rupees] of byHand) {
    const { body } = await earnings(await wanted(people), `price=${price}&share=${share}`);
    assert.deepEqual(
      [body.people.to, body.price, body.share, body.before_fees_and_tax],
      [
        people,
        { rupees: price, since: null },
        { percent: share, source: "asked", since: null },
        { from: rupees, to: rupees },
      ],
    );
  }
});

test("VD-622.03 a price or a share that cannot be is 400 with the field's name", async () => {
  const drama = await wanted(100);
  /** @type {Record<string, string[]>} */
  const wrong = {
    price: ["0", "2001", "49.5", "-1", "x", "", "1e3"],
    share: ["0", "100.1", "5.55", "-5", "x", ""],
  };
  for (const [field, values] of Object.entries(wrong))
    for (const value of values) {
      const { status, body } = await earnings(drama, `${field}=${value}`);
      assert.deepEqual([status, body.issues[0].path], [400, field], `${field}=${value}`);
    }
});

test("VD-622.06 200 opens one after the other on this machine alone: p95 under 500 ms, from the day numbers and no raw record", async () => {
  const drama = await released(clockTime(400, "20:00"));
  await admin.query(
    `insert into app.day_counts (day, drama_id, kind, key, n, viewers) select $2::date - d, $1, k, case when k = 'share' then x::text else '' end, 40, 30
     from generate_series(1, 366) d, unnest(array['wall_seen', 'wall_tapped', 'tell_me', 'share']) k, generate_series(1, case when k = 'share' then 60 else 1 end) x`,
    [drama.id, dayOf(Date.now())],
  );
  await admin.query("analyze app.day_counts");
  const raw = () =>
    rowOf(`select coalesce(sum(coalesce(seq_tup_read, 0) + coalesce(idx_scan, 0)), 0)::int as looks, (select coalesce(sum(seq_scan), 0)::int from pg_stat_user_tables where relname = 'day_counts') as whole
      from pg_stat_user_tables where relname ~ '^(watch_events|watch_signals|watch_cards|watch_viewers)'`);
  await earnings(drama.id, "price=49");
  await new Promise((done) => setTimeout(done, 1200));
  const before = await raw();
  /** @type {number[]} */
  const took = [];
  for (let i = 0; i < 200; i++) {
    const at = performance.now();
    assert.equal((await earnings(drama.id, `price=${i + 1}`)).status, 200);
    took.push(performance.now() - at);
  }
  await new Promise((done) => setTimeout(done, 1200));
  assert.deepEqual(await raw(), before, "no raw record, and never the whole table");
  const p95 = took.toSorted((a, b) => a - b)[189] ?? Infinity;
  console.log(JSON.stringify({ evidence: "VD-622.06", calls: 200, p95_ms: Math.round(p95) }));
  assert.ok(p95 < 500, `${String(p95)} ms`);
});
