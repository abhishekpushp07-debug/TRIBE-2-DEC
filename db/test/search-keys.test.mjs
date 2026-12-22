// VD-414.12, VD-417.02 (plan 07): the worker's part: rows under a new key rule while search runs, and the numbers it sorts by.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { force, times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { inHindi, inRoman, titleOf } from "./search-titles.ts";
import { release } from "./search-world.ts";

const app = await openSearch("search_keys");
after(() => app.close());
const desk = { pool: app.s.worker, worker: "test-worker" };
/** @type {typeof import("../../apps/worker/dist/src/feed/search-keys.js")} */
let keys;
/** @type {typeof import("../../apps/worker/dist/src/feed/search-watched.js")} */
let watched;
before(async () => {
  const missing = () => assert.fail("the worker's search jobs exist");
  keys = await import("../../apps/worker/dist/src/feed/search-keys.js").catch(missing);
  watched = await import("../../apps/worker/dist/src/feed/search-watched.js").catch(missing);
});

/** A second rule that writes q for k, so no key of the first one is left in a new row. */
async function newRule() {
  for (const sql of [
    "insert into app.key_steps select 2, step, how, beyond, find, put from app.key_steps where rule = 1",
    "insert into app.key_words select 2, word, put from app.key_words where rule = 1",
    "insert into app.key_steps values (2, 133, 'letters', false, 'k', 'q')",
    "create or replace function app.search_rule() returns integer language sql immutable parallel safe set search_path = '' as $$ select 2 $$",
  ])
    await app.s.seed(sql);
}
/** Searches for one title after the other until it is told to stop; answers how many it asked and which it did not find. */
/** @param {readonly string[]} typed @param {readonly string[]} ids @param {AbortSignal} signal */
async function searching(typed, ids, signal) {
  const lost = [];
  let asked = 0;
  for (; !signal.aborted; asked += 1) {
    const n = asked % ids.length;
    const { status, body } = await app.ask(typed[n] ?? "");
    if (status !== 200 || !body.dramas.some((card) => card.id === ids[n])) lost.push(typed[n]);
  }
  return { asked, lost };
}
test("VD-414.12 a new rule goes in while search runs: nothing is lost, a stopped run goes on, no step holds a row for long", async (t) => {
  const titles = times(1200, (n) => titleOf(n, 20_000));
  const ids = await release(
    app.s,
    titles.map((title) => ({ title: inHindi(title) })),
  );
  const old = async () => {
    const left = await app.s.seed("select drama_id as id from app.search_dramas where rule = 1");
    return left.length;
  };
  const [done, stop] = [new AbortController(), new AbortController()];
  const meanwhile = searching(titles.map(inRoman), ids, done.signal);
  await newRule();
  await new Promise((settled) => setTimeout(settled, keys.SETTLE_MS));
  /** @type {number[]} */
  const steps = [];
  const step = (/** @type {number} */ ms) => {
    if (steps.push(ms) === 20) stop.abort();
  };
  assert.ok((await keys.rewriteKeys(desk, { signal: stop.signal, step })) > 0);
  const left = await old();
  assert.ok(left > 0 && left < 1200, `${left} rows left`);
  await keys.rewriteKeys(desk, { step });
  assert.equal(await old(), 0);
  done.abort();
  const { asked, lost } = await meanwhile;
  assert.deepEqual(lost, []);
  const sorted = steps.toSorted((a, b) => a - b).map(Math.round);
  t.diagnostic(
    `${asked} searches meanwhile; a step held its rows ${sorted[Math.floor(sorted.length / 2)] ?? 0} ms, at most ${sorted.at(-1) ?? 0} ms`,
  );
  assert.ok((sorted.at(-1) ?? 0) < 500);
  assert.equal(await keys.rewriteKeys(desk), 0, "nothing is left to do");
});

test("VD-414.12 a step takes fewer rows where each one is slow, so that nobody waits 50 ms for one", async (t) => {
  const ids = await release(
    app.s,
    times(60, (n) => ({ title: `Dheere Dheere ${n}` })),
  );
  await force(app.s, "update app.search_dramas set rule = 1 where drama_id = any ($1)", [ids]);
  await app.s.seed(`create function app.slowly() returns trigger language plpgsql as
    $$ begin perform pg_sleep(0.01); return new; end $$`);
  await app.s.seed(
    "create trigger slowly before insert or update on app.search_dramas for each row execute function app.slowly()",
  );
  /** @type {number[]} */
  const steps = [];
  const step = (/** @type {number} */ ms) => void steps.push(ms);
  assert.equal(await keys.rewriteKeys(desk, { step }), 60);
  await app.s.seed("drop function app.slowly() cascade");
  t.diagnostic(`${steps.length} steps, the longest took ${Math.round(Math.max(...steps))} ms`);
  assert.ok(steps.length >= 20, `${steps.length} steps for 60 rows of 10 ms each`);
});

test("VD-413.01 a public drama or channel without a row gets one, whatever happened to it", async () => {
  const ids = await release(
    app.s,
    times(30, (n) => ({ title: `Khoya Paya ${n}` })),
  );
  await app.s.seed("delete from app.search_dramas where drama_id = any ($1)", [ids]);
  await app.s.seed("delete from app.search_channels");
  assert.equal(
    await keys.fillMissing(desk),
    30 + Number((await app.s.seed("select count(*)::int as n from app.channels"))[0]?.n),
  );
  assert.equal((await app.ids("khoya paya")).length, 20);
});

test("VD-417.02 most watched counts who kept watching: 10,000 starts with 500 finishes stand below 1,000 with 500", async () => {
  const ids = await release(
    app.s,
    times(40, (n) => ({ title: `Garam Chai ${n}`, minutes: 40 - n })),
  );
  const days = ids.map((id, n) => ({
    id,
    starts: n % 2 === 0 ? 10_000 : 1_000,
    finishes: 500 - n,
  }));
  await app.s.seed(
    `insert into app.episode_days (day, episode_id, drama_id, starts, finishes)
     select current_date - 1, e.id, e.drama_id, x.starts, x.finishes from json_to_recordset($1) as x (id uuid, starts int, finishes int)
     join app.episodes e on e.drama_id = x.id`,
    [JSON.stringify(days)],
  );
  assert.ok((await watched.countWatched(desk, new Date())) >= 40);
  const kept = ids.filter((_, n) => n % 2 === 1);
  const opened = ids.filter((_, n) => n % 2 === 0);
  assert.deepEqual(await app.ids({ q: "garam chai", sort: "watched" }), kept);
  assert.deepEqual(
    await app.ids({ q: "garam chai", sort: "newest" }),
    ids.toReversed().slice(0, 20),
  );
  assert.equal(opened.length, 20);
  const channel = await app.s.seed("select max(watched)::int as n from app.search_channels");
  assert.ok(Number(channel[0]?.n) > 0);
  assert.equal(
    await watched.countWatched(desk, new Date()),
    0,
    "what did not change is not written again",
  );
});

test("VD-414.12 a member or guest cannot start these jobs", async () => {
  const member = await app.s.account();
  for (const who of [null, member])
    await assert.rejects(app.s.as(who, "select app.search_write(array[$1::uuid])", [member.id]), {
      code: "42501",
    });
});
