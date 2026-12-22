// VD-403, VD-404, VD-420 (plan 07): the lists that follow from what people watched.
import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { RankKit } from "../../../db/test/feed-rank-kit.ts";
import { mark, watch } from "../../../db/test/feed-watch.ts";
import { longer } from "../../../db/test/feed-member.ts";
import { plant, times } from "../../../db/test/feed-world.ts";
import { buildFeed } from "../dist/src/feed/build.js";
import { refreshInputs } from "../dist/src/feed/inputs.js";

const kit = await RankKit.open("feed_rank", { refreshInputs, buildFeed });
after(() => kit.s.close());
beforeEach(() => kit.clear());

/** Counts the last nine days as the worker would have, day by day. */
async function history() {
  for (const day of [-6, -3, 0]) await kit.refresh(day);
}
/** 150 dramas on an ordinary day: the first has 170 viewers a day, each next one fewer; six in ten go on. */
async function ordinary() {
  const ids = await kit.dramas(150);
  await watch(
    kit.s,
    times(9, (k) => k - 8).flatMap((day) =>
      ids.map((drama, i) => ({
        drama,
        day,
        first: 1 + ((i * 37) % 700),
        viewers: 170 - i,
        on: Math.round((170 - i) * 0.6),
      })),
    ),
  );
  return ids;
}

test("VD-403.01 a drama at three times its own day climbs 20 places or more, a steady one keeps its place", async () => {
  await ordinary();
  await history();
  const first = await kit.order("trending");
  assert.equal(first.length, 100);
  const riser = first[70] ?? "";
  await watch(kit.s, [{ drama: riser, first: 200, viewers: 300, on: 180 }]);
  await kit.refresh();
  const next = await kit.order("trending");
  assert.ok(next.indexOf(riser) <= 50, `from place 71 to ${next.indexOf(riser) + 1}`);
  assert.deepEqual(
    next.filter((id) => id !== riser),
    first.filter((id) => id !== riser),
    "the others keep their order",
  );
});

test("VD-403.02, VD-403.04 neither a burst of opens nor bulk new phones reach the top 50; a real hit keeps its place", async () => {
  const ids = await ordinary();
  const [opened, bought, hit] = [ids[120] ?? "", ids[130] ?? "", ids[20] ?? ""];
  await history();
  const before = await kit.order("trending");
  await watch(
    kit.s,
    times(100, (i) => ({
      drama: opened,
      first: 50_001,
      viewers: 500,
      watched: 1000 + i,
      share: 10,
    })),
  );
  await longer(kit.s, [bought], 5);
  const bots = { first: 60_001, viewers: 5000, on: 5000, episodes: 5, share: 1000, fresh: true };
  await watch(kit.s, [{ drama: bought, ...bots }]);
  // One in ten of today's viewers of the hit has a phone that is new today.
  await kit.s.seed(
    `update app.watch_viewers set viewer_id = overlay((select uuidv7())::text placing right(viewer_id::text, 12) from 25)::uuid
     where day = (now() at time zone 'Asia/Kolkata')::date and right(viewer_id::text, 1) = '5' and subject_id in (select id from app.episodes where drama_id = $1)`,
    [hit],
  );
  await kit.refresh();
  const next = await kit.order("trending");
  for (const id of [opened, bought]) assert.equal(next.slice(0, 50).includes(id), false);
  assert.ok(
    Math.abs(next.indexOf(hit) - before.indexOf(hit)) < 3,
    `${before.indexOf(hit)} to ${next.indexOf(hit)}`,
  );
});

test("VD-403.06 an old drama that holds people stands above a new one they leave", async () => {
  const [old] = await kit.dramas(1, 60);
  const [young] = await kit.dramas(1, 1);
  await watch(
    kit.s,
    times(9, (k) => ({ drama: old ?? "", day: k - 8, viewers: 500, on: 350 })),
  );
  await watch(
    kit.s,
    times(2, (k) => ({ drama: young ?? "", day: k - 1, viewers: 500, on: 100 })),
  );
  await history();
  for (let build = 0; build < 100; build += 1)
    assert.deepEqual(await kit.order("trending"), [old, young], `build ${build}`);
  assert.deepEqual(await kit.order("feed"), [old, young]);
});

test("VD-403.07 what nobody watched for three days leaves trending, and the list stays full", async () => {
  const ids = await ordinary();
  await history();
  const top = ids[0] ?? "";
  assert.equal((await kit.order("trending"))[0], top);
  await watch(
    kit.s,
    times(3, (k) => k + 1).flatMap((day) =>
      ids.slice(1).map((drama, i) => ({ drama, day, viewers: 170 - i, on: 100 })),
    ),
  );
  await kit.refresh(3);
  const next = await kit.order("trending", 3);
  assert.deepEqual([next.length, next.includes(top)], [100, false]);
});

test("VD-403.08 with little watching the newest fill the gaps, and with none the list is the order of release", async () => {
  const ids = await kit.dramas(40, 0);
  await kit.refresh();
  assert.deepEqual(await kit.order("trending"), ids);
  const seen = [ids[30], ids[12], ids[25], ids[39], ids[7]].map(String);
  await watch(
    kit.s,
    seen.map((drama, i) => ({ drama, viewers: 100 - i, on: 60 - i })),
  );
  await kit.refresh();
  for (const kind of ["trending", "feed"])
    assert.deepEqual(
      await kit.order(kind),
      [...seen, ...ids.filter((id) => !seen.includes(id))],
      kind,
    );
});

test("VD-404.06 after their first shows the dramas that hold people stand above those that do not", async () => {
  const ids = await kit.dramas(200, 2);
  await watch(
    kit.s,
    ids.map((drama, i) => ({
      drama,
      first: 1 + i,
      viewers: 200,
      on: i % 2 === 0 ? 120 : 30,
      share: i % 2 === 0 ? 800 : 300,
    })),
  );
  await kit.refresh();
  const list = await kit.order("feed");
  const good = new Set(ids.filter((_, i) => i % 2 === 0));
  assert.ok(list.slice(0, 100).filter((id) => good.has(id)).length >= 90);
});

test("VD-420.02 dramas with equal numbers stand by their id, the same in every build", async () => {
  const ids = await plant(
    kit.s,
    times(40, (i) => ({ channel: kit.channel(i), minutes: 1440 })),
  );
  await watch(
    kit.s,
    ids.map((drama) => ({ drama, viewers: 100, on: 60 })),
  );
  await kit.refresh();
  for (let build = 0; build < 10; build += 1)
    for (const kind of ["trending", "feed"])
      assert.deepEqual(await kit.order(kind), ids.toSorted(), kind);
});

test("VD-420.06 a drama that 5% of its viewers hide falls; 200 who never watched it move nothing", async () => {
  const ids = await ordinary();
  await history();
  const first = await kit.order("feed");
  const drama = first[20] ?? "";
  for (const kind of ["hide", "report"])
    await mark(kit.s, drama, { kind, first: 5001, count: 200 });
  await kit.refresh();
  assert.deepEqual(await kit.order("feed"), first);
  const i = ids.indexOf(drama);
  await mark(kit.s, drama, {
    kind: "hide",
    first: 1 + ((i * 37) % 700),
    count: Math.ceil((170 - i) * 0.05),
  });
  await kit.refresh();
  assert.ok((await kit.order("feed")).indexOf(drama) > 20);
});
