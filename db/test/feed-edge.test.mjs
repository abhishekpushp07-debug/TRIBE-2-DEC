// VD-401.08 (plan 07): dramas taken off are gone from every open version of a list within a minute, for a phone behind the edge.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { openCards } from "./card-lab.ts";
import { plant, times } from "./feed-world.ts";
import { EdgeMinute } from "./edge-minute.ts";

const { app, apis } = await openCards("feed_edge", {});
after(() => app.close());

test("VD-401.08 100 held dramas are out of 25 pages of three versions within 60 seconds at the edge, and in seconds here", async (t) => {
  const all = await plant(
    app.s,
    times(499, (i) => ({ channel: app.channel(i), minutes: 90 + i })),
  );
  for (const turn of [0, 1, 2]) {
    await plant(app.s, [{ channel: app.channel(turn), minutes: turn }]);
    await app.build(turn * 10);
  }
  const pages = [1, 2, 3].flatMap((version) =>
    times(25, (i) => `language=hi&version=${version}&page=${i + 1}`),
  );
  const paths = pages.map((query) => `/api/v1/public/feed?${query}`);
  const edge = new EdgeMinute(apis[0]?.url ?? "");
  await edge.warm(paths);
  const gone = new Set(all.filter((_, i) => i % 5 === 0));
  /** @param {string} text */
  const shows = (text) => [...gone].filter((id) => text.includes(id)).length;
  const first = await Promise.all(paths.map((path) => edge.read(path)));
  const places = first.map(({ text }) => shows(text)).reduce((sum, n) => sum + n);
  assert.ok(places >= 298, "each of the three versions shows them");
  await app.s.asWorker("update app.dramas set held = true where id = any ($1)", [[...gone]]);
  const [here, { last, reads, texts }] = await Promise.all([
    app.untilGone(pages, gone),
    edge.minuteAfter(paths, (text) => shows(text) > 0),
  ]);
  t.diagnostic(
    `last seen after ${last} s in ${reads} reads; ${Math.round(here.took)} ms at the origin`,
  );
  assert.ok(last > 0 && last < 60, `${last} s`);
  const there = all.filter((id) => texts.join().includes(id));
  assert.deepEqual(
    there,
    all.filter((id) => !gone.has(id)),
    "and every other drama stays",
  );
});
