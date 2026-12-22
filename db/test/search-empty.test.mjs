// VD-417.09 to VD-417.14 (plan 07): what an empty search offers, and who is slowed for sending nonsense.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { nonsense } from "./search-slips.ts";
import { inRoman, titleOf, word } from "./search-titles.ts";
import { release } from "./search-world.ts";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await openSearch("search_empty");
after(() => app.close());
const GENRES = ["romance", "horror", "comedy", "revenge", "family"];
/** @type {string[]} */
let ids;
before(async () => {
  ids = await release(
    app.s,
    times(200, (n) => ({
      title: `${inRoman(titleOf(n, 30_000))} ${n}`,
      genres: [GENRES[n % 5] ?? ""],
      language: n % 4 === 0 ? "ta" : "hi",
      rating: n % 10 === 9 ? "UA16" : "U",
    })),
  );
  await buildFeed({ pool: app.s.worker, worker: "test-worker" }, new Date());
  const { body } = await app.ask(nonsense(1));
  assert.ok(body.empty, "an empty search says what to do");
});
/** What an empty answer offers instead. @param {string | Record<string, string>} query */
async function instead(query) {
  const { empty } = (await app.ask(query)).body;
  assert.ok(empty, JSON.stringify(query));
  assert.ok(empty.instead.dramas.length >= 3, JSON.stringify(query));
  return empty.instead;
}

test("VD-417.09 every empty search offers playable dramas, and a search with a result offers none", async () => {
  for (const typed of times(100, (n) => nonsense(n + 200))) await instead(typed);
  for (const typed of ["😡", "", { q: nonsense(3), language: "as", genre: "horror" }])
    await instead(typed);
  assert.equal((await app.ask(inRoman(titleOf(3, 30_000)))).body.empty, null);
});

test("VD-417.11 the offered dramas follow a genre or language word in either script, and none is away or UA16", async () => {
  const away = ids.slice(0, 40);
  await app.s.seed("update app.dramas set held = true where id = any ($1)", [away.slice(0, 20)]);
  await app.s.seed("update app.dramas set state = 'hidden' where id = any ($1)", [away.slice(20)]);
  const words = {
    horror: ["horror", "हॉरर", "bhoot", "भूत"],
    comedy: ["comedy", "कॉमेडी", "mazedar"],
    revenge: ["badla", "बदला", "revenge", "inteqam"],
    romance: ["romance", "रोमांटिक", "pyaar", "प्यार", "love"],
    family: ["family", "parivar", "परिवार"],
  };
  const pairs = Object.entries(words).flatMap(([genre, typed]) =>
    typed.map((one) => ({ genre, one })),
  );
  const asked = times(pairs.length * 3, (n) => {
    const { genre = "", one = "" } = pairs[n % pairs.length] ?? {};
    return { genre, q: `${one} ${nonsense(n + 300)}` };
  });
  for (const { genre, q } of asked) {
    const offered = await instead(q);
    assert.deepEqual([offered.language, offered.genre], ["hi", genre], q);
    for (const card of offered.dramas) {
      assert.deepEqual([card.genres, card.rating, card.language], [[genre], "U", "hi"]);
      assert.equal(away.includes(card.id), false);
    }
  }
  for (const typed of [
    `tamil ${nonsense(400)}`,
    "தமிழ்நாட்டு",
    { q: nonsense(401), language: "ta" },
  ]) {
    const offered = await instead(typed);
    assert.equal(offered.language, "ta");
    for (const card of offered.dramas) assert.equal(card.language, "ta");
  }
});

test("VD-417.10 a title within two letters is offered first when nothing is near enough to show", async (t) => {
  const titles = times(100, (n) => word(80_000 + n)[n % 2 === 0 ? "roman" : "hindi"]);
  await release(
    app.s,
    titles.map((title) => ({ title })),
  );
  /** The empty answers, by what was typed: two letters of the title are missing. */
  const offered = [];
  for (const title of titles) {
    const letters = Array.from(title);
    const typed = letters.toSpliced(2, 2).join("");
    const { empty } = (await app.ask(typed)).body;
    if (empty) offered.push({ typed, title, maybe: empty.maybe });
  }
  t.diagnostic(`${offered.length} were empty`);
  assert.ok(offered.length >= 40);
  assert.deepEqual(
    offered.filter(({ maybe }) => maybe === null),
    [],
  );
  for (const { maybe } of offered) assert.ok((await app.ids(String(maybe))).length > 0);
  await release(app.s, [{ title: "Zid" }]);
  const { dramas, empty } = (await app.ask("zad")).body;
  assert.deepEqual([dramas, empty?.maybe], [[], "Zid"]);
});

test("VD-417.14 one address is slowed after 60 searches without a result in a minute, and nobody else is", async () => {
  const address = "203.0.113.7";
  let refused = 0;
  for (const typed of times(100, (n) => nonsense(n + 1000)))
    if ((await app.ask(typed, { address })).status === 429) refused += 1;
  assert.ok(refused >= 40, `${refused} of 100 were refused`);
  const next = await app.ask(nonsense(2000), { address });
  assert.deepEqual([next.status, next.body.code], [429, "RATE_LIMITED"]);
  assert.match(String(next.headers.get("retry-after")), /^\d+$/u);
  assert.equal(next.headers.get("cache-control"), "no-store");
  assert.equal((await app.ask(nonsense(2000), { address: "203.0.113.8" })).status, 200);
  const known = inRoman(titleOf(51, 30_000));
  const crowd = await Promise.all(
    times(500, (n) => app.ask(n % 20 === 0 ? nonsense(n % 40) : known, { address: "203.0.113.9" })),
  );
  assert.equal(crowd.filter(({ status }) => status !== 200).length, 0);
});
