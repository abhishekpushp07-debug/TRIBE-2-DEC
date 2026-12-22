// VD-414.01, VD-416.03 (plan 07): the API follows the same key rule as the database, so a typed word costs it no question.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { Stage } from "./drama.ts";
import { times } from "./feed-world.ts";
import { inHindi, inRoman, mixed, titleOf } from "./search-titles.ts";

/** @type {Stage} */
let s;
/** @type {typeof import("../../apps/api/dist/src/drama/feed/search-key.js")} */
let twin;
before(async () => {
  twin = await import("../../apps/api/dist/src/drama/feed/search-key.js").catch(() =>
    assert.fail("the API knows the key rule"),
  );
  s = await Stage.open("search_twin");
});
after(() => s.close());

/** @param {string} name */
const read = (name) =>
  JSON.parse(readFileSync(new URL(`../../tests/drama/${name}.json`, import.meta.url), "utf8"));
/** Random letters out of every alphabet the key knows, with signs between them. @param {number} n */
function noise(n) {
  const starts = [
    32, 97, 0x900, 0x980, 0xa00, 0xa80, 0xb00, 0xb80, 0xc00, 0xc80, 0xd00, 0x600, 0x430, 0x2000,
    0xc0, 0x3b1,
  ];
  return times(12, (i) => {
    const x = mixed(n * 31 + i);
    return String.fromCodePoint((starts[(n + (i % 3)) % starts.length] ?? 97) + (x % 25));
  }).join("");
}

test("VD-414.01 the API and the database give one key for 5,000 texts in every script", async () => {
  const texts = [
    ...[
      ...read("words-100"),
      ...read("words-unseen"),
      ...Object.values(read("words-scripts")).flat(),
    ].flat(),
    ...times(2000, (n) =>
      n % 2 === 0 ? inHindi(titleOf(n, 60_000)) : inRoman(titleOf(n, 60_000)),
    ),
    ...times(2500, noise),
    "É très Ça",
    "10th रात 2",
    "O'Brien",
    "ＦＵＬＬ width",
    "x\u00a0y",
    "",
  ];
  const { rows } = await s.admin.query(
    `select app.search_sound(x, 1, 19) as plain, app.search_sound(x, 1) as sound, app.search_key(x) as key
     from unnest($1::text[]) with ordinality as t (x, n) order by n`,
    [texts],
  );
  const [rule] = await twin.readRules(s.api);
  assert.ok(rule);
  const wrong = texts.filter((text, i) => {
    const sound = rule.sound(text);
    const [mine, theirs] = [[rule.plain(text), sound, rule.mapped(sound)], rows[i]];
    return mine.join("|") !== [theirs.plain, theirs.sound, theirs.key].join("|");
  });
  assert.ok(texts.length >= 4800);
  assert.deepEqual(wrong, []);
});

test("VD-405.02 a typed word names a genre or a language in every script and spelling, and a title names none", async () => {
  const [rule] = await twin.readRules(s.api);
  const typed = ["Bhoot wali kahani", "pyar", "प्यार", "crime story", "Meri Kahani 304", ""];
  assert.deepEqual(
    typed.map((text) => rule?.genre(text)),
    ["horror", "romance", "romance", "crime", undefined, undefined],
  );
  assert.deepEqual(
    ["telugu drama", "తెలుగు", "drama"].map((text) => rule?.language(text)),
    ["te", "te", undefined],
  );
});
