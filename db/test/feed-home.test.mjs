// VD-411 (plan 07): home: one shared answer per language, its shelves in order with ten cards each, and the chips.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { GENRES } from "@tribe/validators";
import { FeedApp } from "./feed-app.ts";
import { ask, longer } from "./feed-member.ts";
import { force, plant, times } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await FeedApp.open("feed_home", startApi, buildFeed);
after(() => app.close());
/** @type {string[]} */
let dramas;
before(async () => {
  dramas = await plant(
    app.s,
    times(420, (i) => ({
      channel: app.channel(i),
      genres: [GENRES[i % 14] ?? ""],
      minutes: 10 + i,
    })),
  );
  await longer(app.s, dramas.slice(0, 100), 5);
  // Four marks: whole; planned longer than it is; still running; whole but with a new part in the making.
  await force(
    app.s,
    "update app.dramas set completed = true, planned_episodes = 5 where id = any ($1)",
    [dramas.slice(0, 25)],
  );
  await force(
    app.s,
    "update app.dramas set completed = true, planned_episodes = 8 where id = any ($1)",
    [dramas.slice(25, 50)],
  );
  await force(
    app.s,
    "update app.dramas set completed = true, planned_episodes = 5 where id = any ($1)",
    [dramas.slice(75, 100)],
  );
  await force(
    app.s,
    `insert into app.episodes (drama_id, owner_id, number, season, state) select id, owner_id, 6, 2, 'draft' from app.dramas where id = any ($1)`,
    [dramas.slice(75, 100)],
  );
  await app.build(0);
});
/** The process keeps an answer for up to 3 seconds and serves it once more while it is made again. */
async function fresh() {
  await new Promise((done) => setTimeout(done, 5200));
  return home();
}
const home = async (language = "hi") => {
  const answer = await ask(app, `GET /api/v1/public/home?language=${language}`);
  assert.equal(answer.status, 200, answer.text);
  return answer.body;
};

test("VD-411.01, VD-411.09 one read gives the shelves in order, ten cards each, none twice in the first three", async () => {
  const before = app.line.sent();
  const answers = await Promise.all(
    [undefined, await app.s.account()].map((as) =>
      app.call("GET /api/v1/public/home?language=hi", { as }),
    ),
  );
  assert.equal(new Set(answers.map(({ text }) => text)).size, 1);
  assert.equal(app.line.sent() - before, 1);
  const size = Buffer.byteLength(answers[0]?.text ?? "");
  assert.ok(size > 0 && size < 60 * 1024, `${size} bytes`);
  const { shelves } = await home();
  assert.deepEqual(
    shelves.map((shelf) => shelf.kind),
    ["trending", "fresh", "genre", "genre", "genre", "genre", "genre", "complete"],
  );
  for (const { dramas: cards, title } of shelves) {
    assert.equal(cards.length, 10);
    assert.ok(title.en.length > 0 && title.hi.length > 0);
  }
  const first = shelves.slice(0, 3).flatMap((shelf) => shelf.dramas.map((card) => card.id));
  assert.equal(new Set(first).size, 30);
});

test("VD-411.03 the chips are the genres and languages with something behind them, and every card matches its chip", async () => {
  const { chips } = await home();
  assert.deepEqual(chips.genres.toSorted(), [...GENRES].toSorted());
  assert.deepEqual(chips.languages, ["hi"]);
  for (const genre of chips.genres) {
    const { dramas: cards } = (await app.page(`language=hi&genre=${genre}`)).body;
    assert.equal(cards.length, 20);
    assert.ok(cards.every((card) => card.genres.includes(genre) && card.language === "hi"));
  }
});

test("VD-411.13 a drama that changes its genre leaves the old chip at once and comes to the new one with the next list", async () => {
  const drama = dramas[0] ?? "";
  await force(app.s, "update app.dramas set genres = '{crime}' where id = $1", [drama]);
  await new Promise((done) => setTimeout(done, 5200));
  await app.ids("language=hi&genre=romance");
  assert.ok(!(await app.ids("language=hi&genre=romance")).includes(drama));
  await app.build(10);
  await new Promise((done) => setTimeout(done, 5200));
  assert.ok((await app.ids("language=hi&genre=crime")).includes(drama));
  assert.ok(!(await app.ids("language=hi&genre=romance")).includes(drama), "not in both");
});

test("VD-411.02, VD-423.01 a genre with nine playable dramas has no shelf and no chip; with ten it is back", async () => {
  const comedy = dramas.filter((_, i) => i % 14 === GENRES.indexOf("comedy"));
  /** Whether it has a chip, and a shelf on home. */
  const there = async () => {
    const { chips, shelves } = await fresh();
    return [chips.genres.includes("comedy"), shelves.some((shelf) => shelf.genre === "comedy")];
  };
  assert.deepEqual(await there(), [true, true], "it stood on home before");
  await app.s.seed("update app.dramas set held = true where id = any ($1)", [comedy.slice(9, 20)]);
  await force(app.s, "update app.dramas set rating = 'UA16' where id = any ($1)", [
    comedy.slice(20),
  ]);
  assert.deepEqual(await there(), [false, false]);
  await app.s.seed("update app.dramas set held = false where id = $1", [comedy[9]]);
  assert.deepEqual(await there(), [true, true]);
});

test("VD-411.10 the shelf of finished dramas holds only those whose every planned episode is out", async () => {
  const whole = new Set(dramas.slice(0, 25));
  const ids = await app.ids("language=hi&list=complete");
  assert.ok(ids.length > 10);
  assert.deepEqual(
    ids.filter((id) => !whole.has(id)),
    [],
  );
  const [first = ""] = ids;
  await app.s.seed("update app.dramas set planned_episodes = 12 where id = $1", [first]);
  await new Promise((done) => setTimeout(done, 5200));
  await app.ids("language=hi&list=complete");
  assert.ok(
    !(await app.ids("language=hi&list=complete")).includes(first),
    "a longer plan takes it off at once",
  );
});

test("VD-411.01 a small language shows what it has, one without dramas an empty home, an unknown one is refused", async () => {
  await plant(
    app.s,
    times(4, (i) => ({ channel: app.channel(i), language: "as" })),
  );
  await app.build(22);
  const small = await home("as");
  assert.deepEqual(
    small.shelves.map((shelf) => [shelf.kind, shelf.dramas.length]),
    [["trending", 4]],
  );
  assert.deepEqual((await home("ur")).shelves, []);
  assert.equal((await app.call("GET /api/v1/public/home?language=fr")).status, 400);
  assert.equal((await app.call("GET /api/v1/public/home")).status, 400);
});
