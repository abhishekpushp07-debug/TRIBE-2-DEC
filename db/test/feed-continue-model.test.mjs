// VD-408.01, .05, .13 (plan 07): the row against a simple model, for a viewer with a long history, and page by page.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { FeedApp } from "./feed-app.ts";
import { timing } from "./feed-scale.ts";
import { Member, longer } from "./feed-member.ts";
import { force, plant, times } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const HISTORIES = Number(process.env.HISTORIES ?? 1000);
const app = await FeedApp.open("feed_continue_model", startApi, buildFeed);
after(() => app.close());
const dramas = await plant(
  app.s,
  times(500, (i) => ({ channel: app.channel(i), minutes: 5000 + i })),
);
await longer(app.s, dramas, 25);
await force(app.s, "update app.episodes set season = 1 + (number - 1) / 9"); // three seasons, one row of numbers

/** A repeatable stream of whole numbers below `n`. @param {number} seed */
function dice(seed) {
  let state = seed + 1;
  return (/** @type {number} */ n) => {
    state = (state * 48_271) % 2_147_483_647;
    return state % n;
  };
}
/** @typedef {{ drama: string, number: number, position: number, finished: boolean, seq: number }} Place */
const PUT = `insert into app.watch_state (viewer_id, episode_id, position_ms, finished, seq)
  select $1, e.id, x.position, x.finished, x.seq
  from json_to_recordset($2) as x(drama uuid, number int, position int, finished boolean, seq bigint)
  join app.episodes e on e.drama_id = x.drama and e.number = x.number`;
/** @param {Member} who @param {readonly Place[]} places */
const put = (who, places) => app.s.seed(PUT, [who.account.id, JSON.stringify(places)]);

/** One card per drama: its newest place, or the start of the next episode. @param {readonly Place[]} places */
function model(places) {
  /** @type {Map<string, Place>} */
  const last = new Map();
  for (const place of places)
    if (place.seq > (last.get(place.drama)?.seq ?? 0)) last.set(place.drama, place);
  return [...last.values()]
    .filter(({ number, finished }) => !(finished && number === 25))
    .toSorted((a, b) => b.seq - a.seq)
    .map((p) => [p.drama, p.finished ? p.number + 1 : p.number, p.finished ? 0 : p.position]);
}
/** Every page of the row. @param {Member} who @param {(page: number) => Promise<void>} [between] */
async function pages(who, between) {
  const cards = [];
  let before = "";
  for (let page = 1; ; page += 1) {
    const { body } = await who.ask(`GET /api/v1/me/continue${before}`);
    assert.ok(body.items.length <= 20);
    cards.push(...body.items.map((i) => [i.drama.id, i.episode.number, i.episode.position_ms]));
    await between?.(page);
    if (body.next === null) return cards;
    before = `?before=${body.next}`;
  }
}

test("VD-408.01 random histories with jumps back give the row a simple model gives", async () => {
  const start = Date.now() - 3_600_000;
  const compare = async (/** @type {number} */ turn) => {
    const roll = dice(turn * 7919);
    const who = await Member.join(app);
    const seen = new Map(
      times(3 + roll(60), (i) => {
        const [drama, number] = [dramas[roll(30)] ?? "", 1 + roll(25)];
        const finished = roll(2) === 1;
        const position = finished ? 90_000 : 30_000 + roll(50_000);
        return [`${drama} ${number}`, { drama, number, position, finished, seq: start + i }];
      }),
    );
    const places = [...seen.values()];
    await put(who, places);
    assert.deepEqual(await pages(who), model(places), `history ${turn}`);
  };
  for (let done = 0; done < HISTORIES; done += 10)
    await Promise.all(times(10, (i) => compare(done + i)));
});

test("VD-408.05 a viewer with 10,000 watched episodes is read by his own key, in one query", async (t) => {
  const who = await Member.join(app);
  const start = Date.now() - 86_400_000;
  const places = dramas.slice(0, 400).flatMap((drama, i) =>
    times(25, (n) => ({
      drama,
      number: n + 1,
      position: 40_000,
      finished: n < 20,
      seq: start + i * 100 + n,
    })),
  );
  await put(who, places);
  const usual = await Member.join(app);
  await put(usual, places.slice(0, 500));
  await app.s.seed("analyze");
  const lines = [];
  for (const [name, member] of /** @type {const} */ ([
    ["10,000 episodes in 400 dramas", who],
    ["500 in 20", usual],
  ])) {
    assert.equal((await member.ask("GET /api/v1/me/continue")).body.items.length, 20);
    const took = [];
    for (let i = 0; i < 40; i += 1) {
      const from = performance.now();
      await member.ask("GET /api/v1/me/continue");
      took.push(performance.now() - from);
    }
    lines.push(`${name}: ${timing(took)}`);
  }
  t.diagnostic(lines.join("; "));
  const indexes = await app.s.seed(
    "select indexname as word from pg_indexes where schemaname = 'app' and tablename = 'watch_state' order by 1",
  );
  // The second holds the day and not the moment, so a record still moves a place on its page (feed-taste.test.mjs).
  assert.deepEqual(
    indexes.map(({ word }) => word),
    ["watch_state_newest_idx", "watch_state_pkey"],
    "no new index on the hot table",
  );
});

test("VD-408.13 500 open dramas come in 25 pages without a gap or a repeat while he keeps watching", async () => {
  const who = await Member.join(app);
  const start = Date.now() - 86_400_000;
  await put(
    who,
    dramas.map((drama, i) => ({
      drama,
      number: 1,
      position: 40_000,
      finished: false,
      seq: start + i,
    })),
  );
  const newest = dramas.at(-1) ?? "";
  let read = 0;
  const cards = await pages(who, async (page) => {
    read = page;
    await who.watch([newest], { number: 1, seconds: 40 + page });
  });
  assert.equal(read, 25);
  assert.deepEqual(
    cards.map(([id]) => id),
    dramas.toReversed(),
  );
});
