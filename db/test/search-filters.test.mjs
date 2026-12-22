// VD-417.01 to VD-417.05 (plan 07): filters and orders on 10,000 dramas against a simple model.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { channels, plant, times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { mixed } from "./search-titles.ts";
import { release } from "./search-world.ts";

const app = await openSearch("search_filters");
after(() => app.close());
const LANGUAGES = "hi en bn te mr ta ur gu kn or ml pa as bho".split(" ");
const GENRES =
  "romance family revenge thriller crime mystery comedy horror fantasy action youth history devotional social".split(
    " ",
  );
const LENGTHS = ["short", "medium", "long"];
/** @param {readonly string[]} list @param {number} seed */
const pick = (list, seed) => list[mixed(seed) % list.length] ?? "";
const model = times(10_000, (n) => ({
  id: "",
  language: pick(LANGUAGES.slice(0, 5), n),
  genres: [...new Set([pick(GENRES, n + 1e6), pick(GENRES, n + 2e6)])],
  minutes: [20, 60, 100][mixed(n + 3e6) % 3] ?? 20,
  complete: mixed(n + 4e6) % 2 === 1,
  watched: mixed(n + 5e6) % 100_000,
}));

before(async () => {
  const homes = await channels(app.s, 50);
  const ids = await plant(
    app.s,
    model.map(({ language, genres }, n) => ({
      channel: homes[n % 50] ?? "",
      language,
      genres,
      minutes: n,
    })),
  );
  for (const [n, one] of model.entries()) one.id = ids[n] ?? "";
  await app.s.seed("set session_replication_role = replica");
  await app.s.seed(
    `with x as (select * from json_to_recordset($1) as x (id uuid, complete boolean, minutes int)),
       d as (update app.dramas d set completed = x.complete, title = 'Naam' from x where d.id = x.id)
     update app.media_assets m set duration_ms = x.minutes * 60000 from x where m.drama_id = x.id and m.kind = 'episode'`,
    [JSON.stringify(model)],
  );
  await app.s.seed("set session_replication_role = origin");
  await app.s.asWorker("select app.search_write($1)", [ids]);
  await app.s.seed(
    `update app.search_dramas s set watched = x.watched, quality = x.watched
     from json_to_recordset($1) as x (id uuid, watched bigint) where s.drama_id = x.id`,
    [JSON.stringify(model)],
  );
  assert.ok((await app.ask("nahinmilega")).body.empty, "an empty search says what to do");
});

/** @typedef {Record<string, string>} Filters */
const isLong = (/** @type {number} */ minutes) => LENGTHS[[20, 60, 100].indexOf(minutes)];
/** What each filter asks of a drama. @type {Record<string, (one: typeof model[0], value: string) => boolean>} */
const ASKS = {
  language: (one, value) => one.language === value,
  genre: (one, value) => one.genres.includes(value),
  length: (one, value) => isLong(one.minutes) === value,
  complete: (one) => one.complete,
};
/** @param {Filters} filters */
const matching = (filters) =>
  model.filter((one) =>
    Object.entries(filters).every(([name, value]) => ASKS[name]?.(one, value) === true),
  );
/** One to four filters; the bits of `n` say which. @param {number} n @returns {Filters} */
function chosen(n) {
  const all = [
    ["language", pick(LANGUAGES.slice(0, 6), n + 10)],
    ["genre", pick(GENRES, n + 20)],
    ["length", pick(LENGTHS, n + 30)],
    ["complete", "1"],
  ];
  return Object.fromEntries(
    all.filter((_, bit) => Math.floor((1 + (n % 15)) / 2 ** bit) % 2 === 1),
  );
}
/** @param {typeof model[0]} a @param {typeof model[0]} b */
function byWatched(a, b) {
  if (a.watched !== b.watched) return b.watched - a.watched;
  return a.id < b.id ? -1 : 1;
}
/** @type {Record<string, (a: typeof model[0], b: typeof model[0]) => number>} */
const ORDERS = {
  best: byWatched,
  watched: byWatched,
  newest: (a, b) => model.indexOf(a) - model.indexOf(b),
};

test("VD-417.01 240 combinations of filters and orders answer what a simple model answers, with and without a word", async () => {
  for (const n of times(240, (i) => i)) {
    const [filters, sort] = [chosen(n), pick(["best", "newest", "watched"], n)];
    const wanted = matching(filters)
      .toSorted(ORDERS[sort])
      .map((one) => one.id);
    const asked = { ...filters, sort, q: n % 2 === 0 ? "naam" : "" };
    const { next, dramas } = (await app.ask(asked)).body;
    const shown = dramas.map((card) => card.id);
    assert.deepEqual(shown, wanted.slice(0, 20), JSON.stringify(asked));
    assert.equal(next === null, wanted.length <= 20);
    if (next !== null && n % 20 === 0)
      assert.deepEqual(await app.ids({ ...asked, after: next }), wanted.slice(20, 40));
  }
});

test("VD-417.03 a card shows how many episodes are out and how long they are together", async () => {
  const { dramas } = (await app.ask({ length: "medium", complete: "1" })).body;
  assert.equal(dramas.length, 20);
  for (const card of dramas)
    assert.deepEqual([card.released, card.length_ms, card.mark], [1, 3_600_000, "complete"]);
});

/** The filters to take off that show the most dramas, and how many. @param {Filters} filters */
function lightest(filters) {
  const counts = Object.keys(filters).map((filter) => {
    const others = Object.entries(filters).filter(([name]) => name !== filter);
    return { filter, dramas: matching(Object.fromEntries(others)).length };
  });
  const most = Math.max(...counts.map((one) => one.dramas));
  return most === 0 ? [null] : counts.filter((one) => one.dramas === most);
}
test("VD-417.04 when filters leave nothing the answer names the one to take off and how many dramas that shows", async () => {
  let empty = 0;
  for (const n of times(120, (i) => i)) {
    const filters = { language: pick(LANGUAGES.slice(5), n), ...chosen(n) };
    if (matching(filters).length > 0) continue;
    empty += 1;
    const { body } = await app.ask({ ...filters, q: n % 3 === 0 ? "naam" : "" });
    const right = lightest(filters).map((one) => JSON.stringify(one));
    assert.ok(right.includes(JSON.stringify(body.empty?.without)), JSON.stringify(filters));
  }
  assert.ok(empty >= 50, `${empty} empty combinations`);
  const [rare = ""] = await release(app.s, [
    { title: "Anokhi Pyaas", language: "ml", genres: ["comedy"] },
  ]);
  const { body } = await app.ask({ q: "anokhi pyaas", language: "ml", genre: "horror" });
  assert.deepEqual(body.empty?.without, { filter: "genre", dramas: 1 });
  assert.deepEqual(await app.ids({ q: "anokhi pyaas", language: "ml" }), [rare]);
});
