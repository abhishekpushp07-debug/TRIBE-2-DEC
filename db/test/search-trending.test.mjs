// VD-419, VD-417.12 (plan 07): words that many different people type, and nothing that names a person or hurts one.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { times } from "./feed-world.ts";
import { openWords } from "./search-jobs.ts";
import { trending, trendingWords, until } from "./search-lists.ts";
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

test("VD-419.02 500 accounts of today and one phone with 10,000 searches push no word into the list", async () => {
  await three("dhamaka");
  const young = await app.s.seed(
    "insert into app.accounts (issuer, subject) select 'https://issuer.test', gen_random_uuid()::text from generate_series(1, 500) returning id",
  );
  await app.s.seed(
    "insert into app.session_epochs (actor_id, epoch) select unnest($1::uuid[]), 1",
    [young.map((row) => row.id)],
  );
  const send =
    "select app.keep_searches('hi', '{dhamaka}', array[app.search_key('dhamaka')], '{0}', '{false}')";
  for (const { id } of young) await app.s.as({ id, token: "" }, send);
  const own = new Own(app, await member(app.s));
  for (let n = 0; n < 200; n += 1) await own.send(times(50, () => ({ word: "dhamaka" })));
  await jobs.build();
  assert.deepEqual(await trendingWords(app), normal.slice(0, 10));
});

test("VD-419.03 no blocked word shows, in any spelling", async () => {
  const blocked = [
    "kutta",
    "kameena",
    "harami",
    "haramkhor",
    "porn",
    "nude",
    "कुत्ता",
    "कमीना",
    "हरामी",
  ];
  for (const title of ["Kutta Kamina", "Harami Haramkhor", "Porn Nude", "कुत्ता कमीना हरामी"])
    await three(title);
  const digits = new Map(Object.entries({ o: "0", i: "1", e: "3", a: "4", s: "5", t: "7" }));
  const isDigit = (/** @type {string} */ letter) => digits.get(letter) ?? letter;
  const ways = [
    (/** @type {string} */ x) => x,
    (/** @type {string} */ x) => x.toUpperCase(),
    (/** @type {string} */ x) => Array.from(x).join(" "),
    (/** @type {string} */ x) => Array.from(x, isDigit).join(""),
    (/** @type {string} */ x) => Array.from(x, (letter) => letter + letter).join(""),
    (/** @type {string} */ x) => `${x} ek`,
    (/** @type {string} */ x) => x.replaceAll("a", "aa"),
  ];
  const forms = times(10_000, (n) => {
    const form = ways[n % 7]?.(blocked[Math.floor(n / 7) % 9] ?? "") ?? "";
    const at = Math.floor(n / 63) % Array.from(form).length;
    const letters = Array.from(form);
    // One letter stretched, at another place each time.
    return n < 63
      ? form
      : letters.toSpliced(at, 1, (letters[at] ?? "").repeat(1 + (Math.floor(n / 63) % 5))).join("");
  });
  await counted(app.s, [...new Set(forms)], 5000);
  await jobs.build();
  assert.deepEqual(await trendingWords(app), normal.slice(0, 10));
});

test("VD-419.04 private names, phone numbers and empty words never show, and a quiet day shows fewer lines", async (t) => {
  await release(app.s, [
    { title: "Ramesh Ki Dukaan" },
    { title: "Verma Niwas" },
    { title: "Akela Titli" },
  ]);
  const planted = times(500, (n) => {
    const digits = String(9_000_000_000 + n * 7_654_321);
    return (
      [
        `ramesh verma ${n}`,
        `sunita ${n} sharma`,
        digits,
        `${digits.slice(0, 5)} ${digits.slice(5)}`,
        "akela titli",
        "nahin milega",
        `suresh${n} gmail com`,
      ][n % 7] ?? ""
    );
  });
  await typed(
    app.s,
    [...new Set(planted)].map((text) => ({ text, people: 200, language: "mr" })),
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
  const start = performance.now();
  await trending(app);
  const before = app.line.sent();
  for (let n = 0; n < 100; n += 1) await Promise.all(times(100, () => trending(app)));
  const refills = Math.ceil((performance.now() - start) / 2000);
  const sent = app.line.sent() - before;
  t.diagnostic(`${sent} messages to the database in ${refills} times 2 s`);
  assert.ok(sent <= refills * 5, `${sent} messages`);
});

test("VD-419.09 a word leaves when a takedown leaves fewer than 3 dramas behind it", async (t) => {
  const [first] = await app.s.seed("select id from app.dramas where title = 'toofan Ek'");
  assert.ok((await trendingWords(app)).includes("toofan"));
  await app.s.asWorker("update app.dramas set held = true where id = $1", [first?.id]);
  t.diagnostic(
    `gone after ${await until(20_000, async () => !(await trendingWords(app)).includes("toofan"))} ms`,
  );
});
