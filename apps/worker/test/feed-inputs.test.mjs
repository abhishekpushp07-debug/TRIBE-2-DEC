// VD-403, VD-420 (plan 07): whom the ranking counts, and how much.
import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { RankKit } from "../../../db/test/feed-rank-kit.ts";
import { mark, watch } from "../../../db/test/feed-watch.ts";
import { buildFeed } from "../dist/src/feed/build.js";
import { refreshInputs } from "../dist/src/feed/inputs.js";

const kit = await RankKit.open("feed_inputs", { refreshInputs, buildFeed });
after(() => kit.s.close());

/** @type {string[]} */
let ids = [];
/** @param {number} i */
const drama = (i) => ids[i] ?? "";
/** Drama 0 has 1,000 known viewers today, 600 of whom went on. */
beforeEach(async () => {
  await kit.clear();
  ids = await kit.dramas(20);
  await watch(kit.s, [{ drama: drama(0), viewers: 1000, on: 600 }]);
});

test("VD-403.03 10,000 full plays of one viewer weigh as much as one", async () => {
  await watch(kit.s, [{ drama: drama(1), viewers: 1, on: 1 }]);
  await watch(kit.s, [
    { drama: drama(2), viewers: 1, on: 1, watched: 90_000_000, share: 1000 },
    { drama: drama(3), viewers: 1, on: 1, share: 1000 },
  ]);
  await kit.refresh();
  const [many, one] = [await kit.inputs(drama(2)), await kit.inputs(drama(3))];
  assert.deepEqual(
    [many?.viewers_7, many?.shares_7, many?.score],
    [one?.viewers_7, one?.shares_7, one?.score],
  );
});

test("VD-403.04 viewers whose id is new carry at most a fifth of the weight", async () => {
  const bulk = { viewers: 5000, on: 5000, share: 1000, fresh: true };
  await watch(kit.s, [
    { drama: drama(1), viewers: 1000, on: 600 },
    { drama: drama(1), first: 100_001, ...bulk },
    { drama: drama(2), viewers: 900, on: 540 },
    { drama: drama(2), first: 200_001, viewers: 100, on: 60, fresh: true },
    { drama: drama(3), first: 300_001, ...bulk },
  ]);
  await kit.refresh();
  const [plain, pushed, real, bought] = [
    await kit.inputs(drama(0)),
    await kit.inputs(drama(1)),
    await kit.inputs(drama(2)),
    await kit.inputs(drama(3)),
  ];
  assert.equal(Number(pushed?.viewers_7), 1250);
  assert.equal(Number(real?.viewers_7), 1000, "10% strangers count in full");
  assert.equal(real?.score, plain?.score);
  assert.equal(Number(bought?.viewers_7 ?? 0), 0);
});

test("VD-403.02 opens under three seconds are nothing", async () => {
  await watch(kit.s, [{ drama: drama(1), viewers: 500, watched: 2999, share: 33 }]);
  await kit.refresh();
  assert.equal(await kit.inputs(drama(1)), undefined);
});

test("VD-403.09, VD-420.06 likes, follows, hides and reports count only from those who watched", async () => {
  await kit.refresh();
  const before = await kit.inputs(drama(0));
  await mark(kit.s, drama(0), { kind: "like", first: 5001, count: 10_000 });
  await mark(kit.s, drama(0), { kind: "follow", first: 5001, count: 5000 });
  await mark(kit.s, drama(0), { kind: "hide", first: 15_001, count: 200 });
  await mark(kit.s, drama(0), { kind: "report", first: 15_001, count: 200 });
  await mark(kit.s, drama(7), { kind: "like", count: 100 }); // a drama nobody watched
  assert.equal(await kit.refresh(), 0);
  await mark(kit.s, drama(0), { kind: "like", count: 100 });
  await kit.refresh();
  const liked = await kit.inputs(drama(0));
  assert.equal(Number(liked?.hearts_7), 100);
  assert.ok(Number(liked?.score) > Number(before?.score));
  await mark(kit.s, drama(0), { kind: "hide", count: 50 });
  await kit.refresh();
  const hidden = await kit.inputs(drama(0));
  assert.equal(Number(hidden?.hides_7), 50);
  assert.ok(Number(hidden?.score) < Number(before?.score), "5% of the viewers hid it");
});

test("VD-403.10 viewers marked as bots leave every day still at hand: the next run equals one that never had them", async () => {
  const days = [-6, -5, -3, -1, 0];
  const people = days.map((day) => ({ drama: drama(0), day, viewers: 1000, on: 600 }));
  await watch(kit.s, people);
  for (const day of days) await kit.refresh(day);
  const clean = await kit.inputs(drama(0));
  assert.equal(Number(clean?.viewers_7), 5000);
  await kit.clear();
  ids = await kit.dramas(20);
  await watch(kit.s, [
    ...people.map((crowd) => ({ ...crowd, drama: drama(0) })),
    ...days.map((day) => ({ drama: drama(0), day, first: 10_001, viewers: 2000, on: 2000 })),
  ]);
  await mark(kit.s, drama(0), { kind: "like", first: 10_001, count: 2000 });
  for (const day of days) await kit.refresh(day);
  assert.equal(Number((await kit.inputs(drama(0)))?.viewers_7), 15_000);
  await kit.s.seed(
    "insert into app.robots (viewer_id) select distinct viewer_id from app.watch_viewers where right(viewer_id::text, 12)::int > 10000",
  );
  await kit.refresh();
  assert.deepEqual({ ...(await kit.inputs(drama(0))), drama_id: "" }, { ...clean, drama_id: "" });
  assert.equal(await kit.refresh(), 0);
});
