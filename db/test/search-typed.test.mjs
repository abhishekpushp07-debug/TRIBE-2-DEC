// VD-413.16, VD-413.17 (plan 07): what people type beside a title: the number of an episode, and signs that mean nothing.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { force, times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { mixed } from "./search-titles.ts";
import { release } from "./search-world.ts";

const app = await openSearch("search_typed");
after(() => app.close());

const inDevanagari = (/** @type {number} */ n) =>
  String(n).replace(/\d/gu, (digit) => String.fromCodePoint(0x966 + Number(digit)));
/** A drama of twelve episodes: ten are out and the first five of them are free. @param {string} title */
async function twelve(title) {
  const [id = ""] = await release(app.s, [{ title }]);
  await app.s.seed(
    "insert into app.episodes (drama_id, owner_id, number) select id, owner_id, n from app.dramas, generate_series(2, 12) n where id = $1",
    [id],
  );
  await app.s.ready(id);
  await force(
    app.s,
    "update app.episodes set state = 'published', published_at = now() where drama_id = $1 and number <= 10",
    [id],
  );
  const rows = await app.s.seed("select number, id from app.episodes where drama_id = $1", [id]);
  return { id, slots: new Map(rows.map((row) => [row.number, row.id])) };
}

const STATES = { 3: "free", 5: "free", 6: "locked", 10: "locked", 12: "later", 40: "later" };
/** What people type for one episode of a drama. @param {string} roman @param {string} hindi @param {number} number */
const typings = (roman, hindi, number) => [
  ...["ep", "episode", "Ep.", "bhag", "part"].map((word) => `${roman} ${word} ${number}`),
  ...["एपिसोड", "भाग", "पार्ट"].map((word) => `${hindi} ${word} ${inDevanagari(number)}`),
];
test("VD-413.16 a title and an episode number bring the drama with that episode: free, locked or not out, 144 of 144", async () => {
  const shows = [
    { title: "Teesri Kasam", roman: "Teesri Kasam", hindi: "तीसरी कसम" },
    { title: "बॉस की दुल्हन", roman: "Boss Ki Dulhan", hindi: "बॉस की दुल्हन" },
    { title: "Raat Ka Raja", roman: "Raat Ka Raja", hindi: "रात का राजा" },
  ];
  const asked = new Set();
  for (const { title, roman, hindi } of shows) {
    const { id, slots } = await twelve(title);
    for (const [key, state] of Object.entries(STATES)) {
      const number = Number(key);
      const wanted = { number, state, id: state === "later" ? null : slots.get(number) };
      for (const text of typings(roman, hindi, number)) {
        asked.add(text);
        const { body } = await app.ask(text);
        assert.deepEqual([body.dramas[0]?.id, body.episode], [id, wanted], text);
      }
    }
  }
  assert.equal(asked.size, 144);
  const [named = ""] = await release(app.s, [{ title: "Teesri Kasam Part 2" }]);
  const first = (await app.ids("teesri kasam part 2"))[0];
  assert.equal(first, named, "a title that ends so is still a title");
});

const SIGNS = `' " \\ % _ & | ! :* <-> ( ) -- ; $1 \0 😡 \ud800 🏳️‍🌈 \u202e {} [ ~ @ # * = + /* */ || <2> \\' '' a ka क् ् ا \u0300 null ::int`;
const HOSTILE = [...SIGNS.split(" "), "' or 1=1 --", "'); drop table app.dramas; --"];
test("VD-413.17 nothing that can be typed gives an error or a slow answer: 1,000 different texts, none run as a query", async (t) => {
  const [alive] = await release(app.s, [{ title: "Abhi Zinda" }]);
  const typed = new Set();
  for (let n = 0; typed.size < 1000; n += 1) {
    const pieces = times(1 + (n % 40), (i) => HOSTILE[mixed(n * 41 + i) % HOSTILE.length] ?? "");
    const text = n % 100 === 0 ? "अ".repeat(200 - n / 100) : pieces.join(n % 3 === 0 ? " " : "");
    typed.add(n % 2 === 0 ? `zehar${text}` : text);
  }
  const took = [];
  for (const [n, q] of [...typed].entries()) {
    const start = performance.now();
    const answer = await app.ask({ q, exact: n % 2 });
    took.push(performance.now() - start);
    assert.equal(answer.status, 200, `${JSON.stringify(q)} ${answer.text}`);
  }
  const slowest = Math.round(Math.max(...took));
  t.diagnostic(`slowest of ${typed.size}: ${slowest} ms`);
  assert.ok(slowest < 300);
  assert.equal(app.line.failed(), 0, "the database refused nothing");
  assert.equal(app.line.sent("zehar"), 0, "a text is a value, never a part of a statement");
  assert.equal((await app.ask("x".repeat(5000))).status, 200);
  for (const path of [
    "q[]=a",
    "q[a]=b",
    "q=a&q=b",
    "q=%ff%fe",
    "q=a&size=1",
    "q=a&sort=best",
    "q=a&length=huge",
    "",
  ]) {
    const { status, text } = await app.call(`GET /api/v1/public/search?${path}`);
    assert.ok([200, 400].includes(status), `${path} ${text}`);
  }
  assert.deepEqual(await app.ids("abhi zinda"), [alive]);
});
