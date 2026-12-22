// VD-410 (plan 07): what the viewers of a drama watched next leads the dramas beside it.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { FeedApp } from "./feed-app.ts";
import { clearWatching, regulars, standIn, watch } from "./feed-watch.ts";
import { plant, times } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";
import { refreshLinks } from "../../apps/worker/dist/src/feed/related.js";

const app = await FeedApp.open("feed_links", startApi, buildFeed);
after(() => app.close());
await standIn(app.s);
const ids = await plant(
  app.s,
  times(1000, (i) => ({
    language: ["hi", "ta", "te", "bn"][i % 4] ?? "",
    genres: [["romance", "family", "crime", "horror", "comedy"][i % 5] ?? "", "social"],
    channel: app.channel(i),
    minutes: 100 + i,
  })),
);
before(() => app.build(0));
const links = () => refreshLinks({ pool: app.s.worker, worker: "w-1" }, new Date());
/** @param {string} id */
const related = async (id) =>
  (await app.call(`GET /api/v1/public/dramas/${id}/related`)).body.dramas.map((card) => card.id);

test("VD-410.05 a link needs 20 viewers, one viewer adds his last 50 dramas, and no viewer is in it", async () => {
  const hindi = ids.filter((_, i) => i % 4 === 0);
  const [from = "", nineteen = "", twenty = ""] = [hindi[150], hindi[151], hindi[152]];
  await watch(
    app.s,
    ids.map((drama) => ({ drama, day: -1, first: 9000, viewers: 1 })),
  );
  assert.equal(await links(), 0, "one viewer of 1,000 dramas makes no link");
  await clearWatching(app.s);
  await watch(app.s, [
    { drama: from, day: -2, first: 100, viewers: 40 },
    { drama: nineteen, day: -1, first: 100, viewers: 19 },
    { drama: twenty, day: -1, first: 119, viewers: 20 },
  ]);
  assert.ok((await links()) > 0);
  const rows = await app.s.seed("select * from app.related");
  assert.deepEqual(
    rows,
    [{ drama_id: from, dramas: [twenty] }],
    "what comes after leads, not back",
  );
  assert.equal((await related(from))[0], twenty);
});

test("VD-410.04 what its viewers really watched next is in the first ten far more often than by chance", async () => {
  await regulars(app.s, 5000);
  const pairs = times(100, (i) => [ids[i * 4] ?? "", ids[((i * 7 + 101) % 200) * 4] ?? ""]);
  await watch(
    app.s,
    pairs.flatMap(([a = "", b = ""], i) => [
      { drama: a, day: -2, first: 1 + i * 30, viewers: 30 },
      { drama: b, day: -1, first: 1 + i * 30, viewers: 25 },
    ]),
  );
  await links();
  let [hits, chance] = [0, 0];
  for (const [i, [a = "", b = ""]] of pairs.entries()) {
    const ten = (await related(a)).slice(0, 10);
    if (ten.includes(b)) hits += 1;
    if (ten.includes(ids[((i * 13 + 58) % 200) * 4] ?? "")) chance += 1; // any other of its language and genre
  }
  assert.ok(hits >= 90 && hits >= chance * 1.2, `${hits} of 100, by chance ${chance}`);
});
