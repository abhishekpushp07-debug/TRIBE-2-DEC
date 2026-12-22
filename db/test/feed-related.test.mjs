// VD-410 (plan 07): the dramas beside a drama: from the shared lists of its language and genres.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { GENRES } from "@tribe/validators";
import { FeedApp } from "./feed-app.ts";
import { ask } from "./feed-member.ts";
import { force, plant, times } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await FeedApp.open("feed_related", startApi, buildFeed);
after(() => app.close());
const LANGUAGES = ["hi", "ta", "te", "bn"];
/** 800 dramas in four languages, two genres each, and one language with only six. */
const made = [
  ...times(800, (i) => ({
    language: LANGUAGES[i % 4] ?? "",
    genres: [GENRES[(i * 5) % 14] ?? "", GENRES[(i * 5 + 3) % 14] ?? ""],
  })),
  ...times(6, () => ({ language: "bho", genres: ["family"] })),
];
const ids = await plant(
  app.s,
  made.map((drama, i) => ({ ...drama, channel: app.channel(i), minutes: 100 + i })),
);
const known = new Map(ids.map((id, i) => [id, made[i]]));
before(() => app.build(0));
/** @param {string} id */
const related = async (id) => {
  const answer = await app.call(`GET /api/v1/public/dramas/${id}/related`);
  assert.equal(answer.status, 200, answer.text);
  return answer.body.dramas.map((card) => card.id);
};

test("VD-410.01 twenty others for every drama: its language first, then its genres, never itself, no copies", async () => {
  for (const [i, id] of ids.entries()) {
    if (i % 8 !== 0 || made[i]?.language === "bho") continue;
    const list = await related(id);
    assert.equal(new Set(list).size, 20);
    assert.ok(!list.includes(id));
    const first = list.slice(0, 10).map((other) => known.get(other));
    assert.ok(first.filter((other) => other?.language === made[i]?.language).length >= 8);
    const near = first.filter(
      (other) => other?.genres.some((g) => made[i]?.genres.includes(g) === true) === true,
    );
    assert.ok(near.length >= 6, `${near.length} of 10 share a genre`);
  }
});

test("VD-410.02 a drama released after the lists were built has a full list at once", async () => {
  const late = await plant(
    app.s,
    times(500, (i) => ({
      channel: app.channel(i),
      language: "ta",
      genres: ["horror"],
      minutes: 0,
    })),
  );
  for (let done = 0; done < 500; done += 20)
    for (const list of await Promise.all(late.slice(done, done + 20).map(related)))
      assert.equal(list.length, 20);
});

test("VD-410.03 a language with six dramas fills up from trending in others", async () => {
  const list = await related(ids[800] ?? "");
  assert.equal(new Set(list).size, 20);
  const own = list.map((id) => known.get(id)?.language === "bho");
  assert.deepEqual(own.slice(0, 6), [true, true, true, true, true, false]);
  assert.ok(own.slice(5).every((one) => !one));
  const { body } = await ask(app, `GET /api/v1/public/dramas/${ids[800] ?? ""}/related`);
  assert.equal(body.language, "bho");
  assert.deepEqual(
    body.dramas.map((card) => card.language === body.language),
    own,
    "each card says its language",
  );
});

test("VD-410.06, VD-410.07, VD-423.01 a held or raised drama leaves every list, which stays full; one answer for all, 404 for what is not public", async () => {
  const drama = ids[4] ?? "";
  const gone = (await related(drama)).slice(0, 9);
  await app.s.seed("update app.dramas set held = true where id = any ($1)", [gone.slice(0, 5)]);
  await force(app.s, "update app.dramas set rating = 'UA16' where id = any ($1)", [gone.slice(5)]);
  await new Promise((done) => setTimeout(done, 9000)); // fresh 2 to 3 s, and up to 5 s old while it is made again
  await related(drama);
  await new Promise((done) => setTimeout(done, 500));
  const now = await related(drama);
  assert.deepEqual([now.length, now.filter((id) => gone.includes(id))], [20, []]);
  const route = `GET /api/v1/public/dramas/${drama}/related`;
  const before = app.line.sent();
  const all = await Promise.all(
    [undefined, await app.s.account()].map((as) => app.call(route, { as })),
  );
  assert.equal(new Set(all.map((answer) => answer.text)).size, 1);
  assert.ok(app.line.sent() - before <= 1, "one read for all");
  for (const id of [gone[0] ?? "", "00000000-0000-4000-8000-000000000000", "x"])
    assert.equal((await app.call(`GET /api/v1/public/dramas/${id}/related`)).status, 404);
});
