// VD-507.02 and VD-505.07 with the plan's numbers: 10,000 scripted plays with a known answer, and 100 paused plays that lead to nobody.
import assert from "node:assert/strict";
import { test } from "node:test";
import { countNow, creator, days, ep, event, plays, rollAll } from "../../../db/test/roll-lab.ts";
import { send } from "../../../db/test/watch-lab.ts";
import {
  admin,
  FOREVER,
  indiaDay,
  inLines,
  makeDay,
  rowOf,
  span,
  uuids,
} from "../../../db/test/drama-lab.ts";

const views = async () => {
  let sum = 0;
  for (const d of await days()) sum += Number(d.views);
  return sum;
};

test("10,000 scripted plays with reloads, robots and the creator's own are 4,217 views, also when they are counted again", async () => {
  const [people, robots, strangers] = [uuids(1500), uuids(2), uuids(700)];
  /** The n-th person and episode who belong together only once. @param {number} n */
  const pair = (n) => ({ viewer: people[n % 1500], episode: ep(1 + Math.floor(n / 1500)) });
  /** @type {[number, (i: number) => object][]} */
  const script = [
    [4215, (i) => ({ ...pair(i), watched: 3000 + (i % 200) * 100 })],
    [2500, (i) => ({ ...pair((i * 7) % 4215), watched: (i % 5) * 2000 })], // opened again, some swiped away at once
    [2000, (i) => ({ viewer: robots[i % 2], episode: ep(6), watched: 5000 })], // two robots, each all day on one episode
    [785, (i) => ({ viewer: strangers[i % 700], episode: ep(5), watched: i % 3000 })], // gone before 3 seconds
    [500, () => ({ viewer: creator.id, episode: ep(1), watched: 30_000 })],
  ];
  const all = script.flatMap(([n, what]) =>
    Array.from({ length: n }, (_, i) => ({ ...what(i), play: ++plays.last })),
  );
  assert.equal(all.length, 10_000);
  await inLines(
    all.sort(() => Math.random() - 0.5),
    event,
  );
  await rollAll();
  assert.equal(await views(), 4217);
  await rollAll();
  assert.equal(await views(), 4217, "read a second time");
  await admin.query("truncate app.watch_viewers, app.episode_days, app.day_counts");
  await rollAll();
  assert.equal(await views(), 4217, "counted anew from nothing");
});

test("100 paused plays by 100 viewers are 100 views, and no raw or counted row holds one of their ids", async () => {
  await makeDay(await indiaDay(0));
  const viewers = uuids(100);
  for (const v of viewers) await span(v, "pause", [0, FOREVER]);
  const at = Date.now() - 60_000;
  // Three records of a second each: 3 seconds of one play.
  for (let i = 0; i < 3; i++) await send(100, at, { viewers, episodes: Array(100).fill(ep(2)) });
  await countNow();
  assert.equal(await views(), 100);
  for (const table of [
    "watch_events",
    "watch_viewers",
    "watch_state",
    "episode_days",
    "day_counts",
  ]) {
    const { text } = await rowOf(
      `select coalesce(string_agg(t::text, ' '), '') as text from app.${table} t`,
    );
    assert.deepEqual(
      viewers.filter((/** @type {string} */ v) => String(text).includes(v)),
      [],
      table,
    );
  }
});
