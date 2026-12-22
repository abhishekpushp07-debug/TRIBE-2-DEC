// VD-419.06 (plan 07): staff take a word out of both lists of words, everywhere within a minute and in all its spellings.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { hiring } from "./safety-kit.ts";
import { openWords } from "./search-jobs.ts";
import { PageEdge, suggested, trendingWords, until } from "./search-lists.ts";
import { Own, member, typed } from "./search-marks.ts";
import { words } from "./search-titles.ts";
import { release } from "./search-world.ts";

const { app, jobs } = await openWords("search_words_out");
after(() => app.close());
const hire = hiring((sql, args) => app.s.seed(sql, args), new Map());
/** @param {{ id: string, token: string } | undefined} who @param {object} body */
const takeOut = (who, body) => app.call("POST /api/v1/staff/words-out", { as: who, body });

/** Ten ways to type one word. @param {{ hindi: string, roman: string }} word */
const spellings = ({ hindi, roman }) => [
  hindi,
  roman.toUpperCase(),
  roman.replaceAll("aa", "a").replaceAll("ee", "i").replaceAll("oo", "u"),
  roman.replaceAll(/([aeiou])\1?/gu, "$1$1$1"),
  `${roman.slice(0, 3)} ${roman.slice(3)}`,
  `${hindi} ek`,
  `do ${roman}`,
  Array.from(roman).join(" "),
  `${roman} ${roman}`,
  `${roman}!`,
];
const twenty = words(500, 20);
const out = twenty.map(({ roman }) => roman);
/** Twelve that stay, each typed by fewer people than any of the twenty. */
const kept = words(700, 12).map(({ roman }) => roman);
const pages = [
  "/api/v1/public/trending-words?language=hi",
  `/api/v1/public/suggest?q=${out[0] ?? ""}&language=hi`,
];
const isThere = (/** @type {string} */ text) =>
  out.some((word) => new RegExp(`"text":"${word}[ "]`, "u").test(text));

test("VD-419.06 20 words that staff take out are gone from the edge's copy within 60 s, with one row of the log for each", async () => {
  const all = [...out, ...kept];
  await release(
    app.s,
    all.flatMap((title) => [1, 2, 3].map((n) => ({ title: `${title} ${n}` }))),
  );
  await typed(
    app.s,
    all.map((text, n) => ({ text, people: 300 - n })),
  );
  await jobs.build();
  assert.deepEqual(await trendingWords(app), out.slice(0, 10));
  const edge = new PageEdge(app.url);
  for (const page of pages) assert.ok(isThere(await edge.read(page)), page);
  const staff = await hire(["reviewer"]);
  for (const text of out) {
    const answer = await takeOut(staff, { text, reason: "private_person" });
    assert.equal(answer.status, 201, answer.text);
  }
  for (const page of pages) await edge.keepOld(page, isThere);
  for (const page of pages) assert.ok(isThere(await edge.read(page)), "a copy from before");
  edge.forward(60);
  for (const page of pages) assert.ok(!isThere(await edge.read(page)), page);
  const log = await app.s.seed(
    "select l.staff_id as id, l.reason as code, o.typed as word from app.staff_log l join app.words_out o on o.id = l.subject where l.act = 'word.take_out' order by l.at, l.id",
  );
  assert.deepEqual(
    log.map((row) => [row.id, row.code, row.word]),
    out.map((text) => [staff.id, "private_person", text]),
  );
});

test("VD-419.06 200 people who search 200 variants of the twenty bring none of them back", async () => {
  const variants = twenty.flatMap(spellings);
  assert.equal(variants.length, 200);
  const search = variants.map((text) => ({ word: text }));
  for (let n = 0; n < 200; n += 10) {
    const people = await Promise.all(variants.slice(n, n + 10).map(() => member(app.s)));
    await Promise.all(people.map((one) => new Own(app, one).send(search)));
  }
  await jobs.build();
  const [least] = await app.s.seed(
    "select min(people) as n from app.search_counts where word = any (array(select app.search_key(x) from unnest($1::text[]) x))",
    [variants],
  );
  assert.ok(Number(least?.n) >= 200, "every one of them was typed by all 200");
  await until(10_000, async () => (await trendingWords(app)).length === 10);
  assert.deepEqual(await trendingWords(app), kept.slice(0, 10));
  for (const { roman, hindi } of twenty)
    for (const start of [roman, hindi]) assert.deepEqual(await suggested(app, start), [], start);
});

test("VD-419.06 a reviewer or a senior takes a word out, for one of the reasons; signs are no word", async () => {
  const good = { text: "Kisi Ka Naam", reason: "misleads" };
  const [senior, admin] = [await hire(["senior"]), await hire(["admin"])];
  const plain = await member(app.s);
  for (const [who, status, code] of /** @type {const} */ ([
    [undefined, 401, "SESSION_EXPIRED"],
    [plain, 404, "NOT_FOUND"],
    [admin, 403, "FORBIDDEN"],
  ])) {
    const answer = await takeOut(who, good);
    assert.deepEqual([answer.status, answer.body.code], [status, code]);
  }
  for (const bad of [{ reason: "I know him" }, { text: "" }, { text: "?!" }, { note: "x" }])
    assert.equal((await takeOut(senior, { ...good, ...bad })).status, 400, JSON.stringify(bad));
  for (const text of [good.text, "kisi ka  NAAM"])
    assert.equal((await takeOut(senior, { ...good, text })).status, 201);
  const rows = await app.s.seed(
    "select typed as word from app.words_out where reason = 'misleads'",
  );
  assert.deepEqual(
    rows.map((row) => row.word),
    ["kisi ka  NAAM"],
    "one row for one word, however it is written",
  );
  for (const who of [plain, admin])
    for (const sql of ["select * from app.words_out", "delete from app.words_out"])
      await assert.rejects(app.s.as(who, sql), { code: "42501" });
});
