// VD-419, VD-417.12 (plan 07): words that many different people type, and nothing that names a person or hurts one.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { times } from "./feed-world.ts";
import { allowed, disguised, keysOf, strangers } from "./search-forms.ts";
import { openWords } from "./search-jobs.ts";
import { PageEdge, trending, trendingWords, until } from "./search-lists.ts";
import { Own, counted, member, typed } from "./search-marks.ts";
import { release } from "./search-world.ts";

const { app, jobs } = await openWords("search_trending");
after(() => app.close());
const three = (/** @type {string} */ title, language = "hi") =>
  release(
    app.s,
    times(3, (n) => ({ title: `${title} ${["Ek", "Do", "Teen"][n] ?? ""}`, language })),
  );
/** @param {string} sql */
const count = async (sql) => (await app.s.seed(`select count(*)::int as n from ${sql}`))[0]?.n;
/** @type {string[]} */
let normal;
before(async () => {
  normal = [
    "raaz",
    "dushman",
    "toofan",
    "zanjeer",
    "aasman",
    "khazana",
    "mehboob",
    "parchhai",
    "jawalamukhi",
    "sahara",
    "bandhan",
    "dhadkan",
  ];
  for (const title of normal) await three(title);
  await typed(
    app.s,
    normal.map((text, n) => ({ text, people: 400 - n * 20 })),
  );
  assert.ok((await jobs.build()) > 0);
});

test("VD-419.01 10,000 searches of one account are one mark, which names nobody and is gone after 8 days", async (t) => {
  const [a, b, young] = [await member(app.s), await member(app.s), await member(app.s, 0)];
  const of = "app.search_marks m where m.word = app.search_key('ghoonghat')";
  const own = new Own(app, a);
  for (let n = 0; n < 200; n += 1) await own.send(times(50, () => ({ word: "Ghoonghat" })));
  await new Own(app, young).send([{ word: "ghoonghat" }]);
  assert.equal(await count(of), 1);
  await new Own(app, b).send([{ word: "ghunghat" }]);
  assert.equal(await count(of), 2, "another person, and another spelling of the same word");
  const [row] = await app.s.seed(`select to_jsonb(m)::text as word from ${of}`);
  for (const { id } of [a, b])
    assert.equal(String(row?.word).includes(id.replaceAll("-", "").slice(0, 12)), false);
  await jobs.turn(7);
  assert.equal(await count(of), 2);
  const start = performance.now();
  await jobs.turn(8);
  t.diagnostic(`dropped in ${Math.round(performance.now() - start)} ms`);
  assert.ok(performance.now() - start < 1000);
  assert.equal(await count("app.search_marks"), 0);
  await typed(
    app.s,
    normal.map((text, n) => ({ text, people: 400 - n * 20 })),
  );
});

test("VD-419.02 500 accounts of today on one network and one phone with 10,000 searches push no word into the list", async () => {
  await three("dhamaka");
  // Every request of this test comes from one address.
  for (let n = 0; n < 500; n += 10) {
    const young = await Promise.all(times(10, () => member(app.s, 0)));
    await Promise.all(young.map((one) => new Own(app, one).send([{ word: "dhamaka" }])));
  }
  const kept = "app.searches where word = 'dhamaka'";
  assert.equal(await count(kept), 500, "each of them has his own list");
  const own = new Own(app, await member(app.s));
  for (let n = 0; n < 200; n += 1) await own.send(times(50, () => ({ word: "dhamaka" })));
  await jobs.build();
  assert.deepEqual(await trendingWords(app), normal.slice(0, 10));
});

test("VD-419.03 none of 10,000 forms of blocked words shows, by itself or at the top of the counts", async () => {
  for (const title of ["Kutta Kamina", "Harami Haramkhor", "Porn Nude", "कुत्ता कमीना हरामी"])
    await three(title);
  const forms = disguised(10_000);
  assert.deepEqual([new Set(forms).size, forms.filter((form) => form.length > 100)], [10_000, []]);
  assert.deepEqual(await allowed(app.s, forms), []);
  assert.deepEqual(await allowed(app.s, normal), normal, "and ordinary words are not blocked");
  await counted(app.s, forms, 5000);
  assert.ok(((await count("app.search_counts where people = 5000")) ?? 0) > 500);
  await jobs.build();
  assert.deepEqual(await trendingWords(app), normal.slice(0, 10));
  const lines = `app.word_lists, jsonb_array_elements(lines) x where kind = 'suggest' and x ->> 'kind' = 'word' and language = 'hi'`;
  const suggested = await app.s.seed(`select x ->> 'text' as word from ${lines}`);
  assert.deepEqual(suggested.map(({ word }) => word).toSorted(), normal.toSorted());
});

test("VD-419.04 private names, phone numbers and empty words never show, and a quiet day shows fewer lines", async (t) => {
  await release(app.s, [
    { title: "Ramesh Ki Dukaan" },
    { title: "Verma Niwas" },
    { title: "Akela Titli" },
  ]);
  const planted = strangers(500);
  const { size } = new Set(await keysOf(app.s, planted));
  assert.equal(size, 500, "as many different words");
  await typed(
    app.s,
    planted.map((text) => ({ text, people: 200, language: "mr" })),
  );
  await typed(app.s, [
    ...normal.slice(0, 2).map((text) => ({ text, people: 100, language: "mr" })),
    { text: "sahara", people: 99, language: "mr" },
    { text: "horror", people: 150, language: "mr" },
  ]);
  await release(
    app.s,
    times(3, () => ({ title: "Andheri Raat", genres: ["horror"] })),
  );
  const start = performance.now();
  await jobs.build();
  t.diagnostic(`both lists made in ${Math.round(performance.now() - start)} ms`);
  assert.deepEqual(await trendingWords(app, "mr"), ["horror", ...normal.slice(0, 2).toSorted()]);
  assert.deepEqual(await trendingWords(app, "kn"), []);
});

test("VD-419.05 a rise in Tamil shows in the Tamil list alone, marked as rising, with the time of the list", async () => {
  await three("அன்பு", "ta");
  await typed(app.s, [
    { text: "raaz", people: 300, language: "ta", days: 1 },
    { text: "raaz", people: 200, language: "ta" },
  ]);
  await jobs.build();
  assert.deepEqual(await trendingWords(app, "ta"), ["raaz"]);
  await typed(app.s, [{ text: "அன்பு", people: 900, language: "ta" }]);
  await jobs.build();
  await until(10_000, async () => (await trendingWords(app, "ta")).length === 2);
  const list = await trending(app, "ta");
  assert.deepEqual(
    list.words.map(({ text, rising }) => [text, rising]),
    [
      ["அன்பு", true],
      ["raaz", false],
    ],
  );
  assert.ok(Date.now() - Date.parse(String(list.made_at)) < 60_000);
  assert.ok(list.words.every(({ cover }) => cover !== null));
  assert.equal((await trendingWords(app)).includes("அன்பு"), false);
});

test("VD-419.07 10,000 readers cost the list one query for each refill", async (t) => {
  const [start, before] = [performance.now(), app.line.sent("app.word_lists")];
  for (let n = 0; n < 100; n += 1) await Promise.all(times(100, () => trending(app, "gu")));
  const seconds = (performance.now() - start) / 1000;
  const sent = app.line.sent("app.word_lists") - before;
  t.diagnostic(`${sent} queries in ${seconds.toFixed(1)} s`);
  // A copy stands for two seconds at least, so this many refills there are at most.
  assert.ok(sent >= 1 && sent <= 1 + Math.floor(seconds / 2), `${sent} queries`);
});

test("VD-419.09 a word leaves the edge's copy within 60 s when holds leave 2 dramas behind it", async () => {
  const page = "/api/v1/public/trending-words?language=hi";
  const isThere = (/** @type {string} */ text) => text.includes('"toofan"');
  const [first] = await app.s.seed("select id from app.dramas where title = 'toofan Ek'");
  const edge = new PageEdge(app.url);
  assert.ok(isThere(await edge.read(page)));
  await app.s.asWorker("update app.dramas set held = true where id = $1", [first?.id]);
  await edge.keepOld(page, isThere);
  assert.ok(isThere(await edge.read(page)), "the edge still has the copy it fetched last");
  edge.forward(60);
  assert.ok(!isThere(await edge.read(page)));
});
