// VD-617.07: the comparison of 5 dramas of 100 episodes over 90 days, out of a table that holds 200 days of them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY, admin, rowOf, rowsOf } from "./drama-lab.ts";
import { clockTime, dayOf, get, released } from "./compare-lab.ts";

/** @type {string[]} */
const ids = [];
for (let i = 0; i < 5; i++)
  ids.push((await released(clockTime(200 + i, "20:00"), { episodes: 100 })).id);
const [first, last] = [dayOf(Date.now() - 90 * DAY), dayOf(Date.now() - DAY)];
// Each row is as wide as in life: its curve has 100 steps.
await rowsOf(
  `insert into app.episode_days (day, episode_id, drama_id, starts, views, engaged, watched_ms, played_ms, finishes, curve)
   select $1::date - n, e.id, e.drama_id, 40 + n % 7, 30 + (e.number * n) % 11, 9, 700000, 600000 + n * e.number, 12 + n % 5, array(select generate_series(100, 1, -1))
   from app.episodes e, generate_series(0, 199) n`,
  [last],
);
await admin.query("vacuum analyze app.episode_days");

const RAW = "relname ~ '^(watch_events|watch_signals|watch_cards|watch_viewers)'";
/** What the database has read so far: a connection tells it at the latest a second after its statement. */
async function reads() {
  await new Promise((done) => setTimeout(done, 1200));
  return rowOf(`select sum(seq_scan) filter (where relname = 'episode_days')::int as whole_table, sum(idx_tup_fetch) filter (where relname = 'episode_days')::int as by_index,
      coalesce(sum(coalesce(seq_tup_read, 0) + coalesce(idx_tup_fetch, 0) + coalesce(idx_scan, 0)) filter (where ${RAW}), 0)::int as raw from pg_stat_user_tables`);
}

test("VD-617.07 5 dramas of 100 episodes over 90 days: 45,000 day rows by index, no raw record, and the sums of plain SQL", async () => {
  const path = `compare?dramas=${ids.join(",")}&from=${first}&to=${last}`;
  await get(path); // the first call of a connection also reads the catalogue
  const before = await reads();
  const { status, body } = await get(path);
  const after = await reads();
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(after.by_index - before.by_index, 45_000);
  assert.equal(after.whole_table - before.whole_table, 0);
  assert.equal(after.raw - before.raw, 0);
  const plain = await rowsOf(
    `select drama_id as id, sum(views)::int as views, sum(played_ms)::float8 as watched_ms, sum(finishes)::float8 / sum(starts)::float8 as finish_share
       from app.episode_days where day between $1 and $2 group by 1`,
    [first, last],
  );
  for (const item of body.items) {
    const { id, views, watched_ms, finish_share } = item;
    assert.deepEqual(
      { id, views, watched_ms, finish_share },
      plain.find((/** @type {any} */ row) => row.id === id),
    );
    assert.equal(item.line.length, 90);
  }
});

test("VD-617.07 200 comparisons of that size one after the other: p95 under 800 ms on this machine alone", async () => {
  const path = `compare?dramas=${ids.join(",")}&from=${first}&to=${last}`;
  /** @type {number[]} */
  const took = [];
  for (let i = 0; i < 200; i++) {
    const at = performance.now();
    assert.equal((await get(path)).status, 200);
    took.push(performance.now() - at);
  }
  const p95 = took.toSorted((a, b) => a - b)[189] ?? Infinity;
  console.log(JSON.stringify({ evidence: "VD-617.07", calls: 200, p95_ms: Math.round(p95) }));
  assert.ok(p95 < 800, `${String(p95)} ms`);
});
