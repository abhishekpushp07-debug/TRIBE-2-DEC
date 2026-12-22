// VD-423 (plan 07, ruling 3): UA16 dramas and the shared lists.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { only } from "./drama.ts";
import { FeedApp } from "./feed-app.ts";
import { plant, times } from "./feed-world.ts";
import { PAGE } from "../../apps/api/dist/src/drama/feed/feed.js";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await FeedApp.open("feed_ratings", startApi, buildFeed);
after(() => app.close());

test("VD-423.02 UA16 dramas stand in their own list, with cards and no file that plays", async () => {
  await plant(
    app.s,
    times(25, (i) => ({ channel: app.channel(i), language: "ml", rating: "UA16" })),
  );
  const calm = await plant(
    app.s,
    times(3, (i) => ({ channel: app.channel(i), language: "ml", rating: "UA13" })),
  );
  await app.build(0);
  assert.deepEqual((await app.ids("language=ml")).toSorted(), calm.toSorted());
  assert.deepEqual((await app.ids("language=ml&genre=family")).toSorted(), calm.toSorted());
  assert.deepEqual((await app.ids("language=ml&list=fresh")).toSorted(), calm.toSorted());
  const grown = await app.page("language=ml&list=ua16");
  assert.deepEqual([grown.body.total, grown.body.dramas.length, grown.body.next], [25, 20, 2]);
  assert.deepEqual(new Set(grown.body.dramas.map((card) => card.rating)), new Set(["UA16"]));
  assert.ok(grown.body.dramas.every((card) => card.episode.play === null));
  // The address is made from the package, so the statement itself must not hand one out.
  for (const [list, has] of /** @type {const} */ ([
    ["ua16", false],
    ["feed", true],
  ])) {
    const { rows } = await app.s.api.query(PAGE, [list, "ml", "", null, 1, 20]);
    /** @type {{ dramas: { episode: { package: string | null } }[] }} */
    const { dramas } = only(rows);
    assert.ok(dramas.length > 0 && dramas.every((d) => (d.episode.package !== null) === has), list);
  }
});

test("VD-423.03 a rating raised to UA16 leaves every default list at once, before the lists are built again", async (t) => {
  const all = await plant(
    app.s,
    times(60, (i) => ({ channel: app.channel(i), language: "pa", rating: "UA13" })),
  );
  await app.build(0);
  const pages = ["feed", "fresh"].flatMap((list) =>
    [1, 2, 3].map((n) => `language=pa&list=${list}&version=1&page=${n}`),
  );
  assert.equal((await Promise.all(pages.map((query) => app.ids(query)))).flat().length, 120);
  const raised = new Set(all.slice(0, 50));
  await app.s.asWorker("update app.dramas set rating = 'UA16' where id = any ($1)", [[...raised]]);
  const { took, shown } = await app.untilGone(pages, raised);
  t.diagnostic(`50 raised dramas gone from the default lists in ${Math.round(took)} ms`);
  assert.equal(shown.length, 20);
});
