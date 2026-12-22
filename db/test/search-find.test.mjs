// VD-413, VD-414 (plan 07): what a search finds and in which order, through the API, among 1,500 other titles.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { channels, times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { inHindi, inRoman, titleOf } from "./search-titles.ts";
import { release } from "./search-world.ts";

/** @param {string} name */
const read = (name) =>
  JSON.parse(readFileSync(new URL(`../../tests/drama/${name}.json`, import.meta.url), "utf8"));
/** @type {[string, string][]} */
const WORDS = read("words-100");
/** @type {[string, string][]} */
const UNSEEN = read("words-unseen");
/** @type {Record<string, [string, string][]>} */
const SCRIPTS = read("words-scripts");

const app = await openSearch("search_find");
after(() => app.close());
const MADE = 1500;
const titles = times(MADE, (n) => titleOf(n, 4000));
/** @type {string[]} */
let made;
before(async () => {
  assert.equal((await app.ask("kuch bhi")).status, 200, "the search answers");
  made = await release(
    app.s,
    titles.map((title, n) => ({ title: n % 2 === 0 ? inHindi(title) : inRoman(title) })),
  );
});
/** Titles in one script, wanted for texts typed in another. @param {readonly (readonly [string, string])[]} pairs */
const plantPairs = (pairs) =>
  release(
    app.s,
    pairs.map(([title]) => ({ title })),
  );

test("VD-413.04 an exact title comes first, in Hindi or English, whatever the letter case and the signs", async () => {
  const known = new Set();
  let first = 0;
  const asked = titles.slice(0, 200).map((title, n) => ({ title, id: made[n] }));
  for (const [n, { title, id }] of asked.entries()) {
    const text = n % 2 === 0 ? `${inHindi(title)}!` : ` ${inRoman(title).toUpperCase()} ?`;
    known.add(text);
    if ((await app.ids(text))[0] === id) first += 1;
  }
  assert.equal(known.size, 200);
  assert.ok(first >= 198, `${first} of 200`);
});

test("VD-414.03 Hindi, English and Roman Hindi typing find the same drama, whichever script its title has", async (t) => {
  const hindi = await plantPairs(WORDS);
  const typedRoman = await app.near(
    WORDS.map(([, roman]) => roman),
    hindi,
    3,
  );
  await app.s.seed("update app.dramas set state = 'hidden' where id = any ($1)", [hindi]);
  const roman = await plantPairs(WORDS.map(([title, typed]) => [typed, title]));
  const typedHindi = await app.near(
    WORDS.map(([title]) => title),
    roman,
    3,
  );
  await app.s.seed("update app.dramas set state = 'hidden' where id = any ($1)", [roman]);
  t.diagnostic(`Roman typing missed ${typedRoman.length} of 100: ${typedRoman.join(", ")}`);
  t.diagnostic(`Hindi typing missed ${typedHindi.length} of 100: ${typedHindi.join(", ")}`);
  assert.ok(typedRoman.length <= 5 && typedHindi.length <= 5);
});

test("VD-414.03 the words the key was never fitted to are found as well", async (t) => {
  const ids = await plantPairs(UNSEEN);
  const missed = await app.near(
    UNSEEN.map(([, roman]) => roman),
    ids,
    3,
  );
  await app.s.seed("update app.dramas set state = 'hidden' where id = any ($1)", [ids]);
  t.diagnostic(`missed ${missed.length} of ${UNSEEN.length}: ${missed.join(", ")}`);
  assert.ok(missed.length <= 6);
});

/** @type {Record<string, string>} */
const LENGTH = { a: "aa", i: "ee", u: "oo", aa: "a", ee: "i", oo: "u" };
/** @type {[RegExp, string][]} */
const LETTERS = [
  [/w/u, "v"],
  [/v/u, "w"],
  [/ph/u, "f"],
  [/f/u, "ph"],
  [/z/u, "j"],
  [/(?<=[pk])y/u, "iy"],
  [/y$/u, "i"],
  [/(?<=[aeiou])([kgjtdpblmnrs])(?=[aeiouh])/u, "$1$1"],
  [/([bcdgjklmnprst])\1/u, "$1"],
];
const VOWEL = /aa|ee|oo|(?<![aeiou])[aiu](?![aeiou])/gu;
/** Up to four other ways to write a Roman word: one vowel longer or shorter, or one letter as others write that sound. */
const spelled = (/** @type {string} */ word) => {
  const vowels = [...word.matchAll(VOWEL)].map(
    ({ 0: one, index }) =>
      word.slice(0, index) + (LENGTH[one] ?? one) + word.slice(index + one.length),
  );
  const letters = LETTERS.map(([find, put]) => word.replace(find, put));
  return [...new Set([...vowels, ...letters])].filter((way) => way !== word).slice(0, 4);
};
test("VD-414.04 300 other spellings of 100 titles find them, none of them the title's own", async (t) => {
  const words = WORDS.map(([, roman]) => ({ roman, typed: spelled(roman) }));
  const count = words.flatMap(({ typed }) => typed).length;
  assert.ok(count >= 300, `${count} spellings`);
  const ids = await plantPairs(words.map(({ roman }) => [`${roman} ek`, ""]));
  const lost = [];
  let found = 0;
  for (const [n, { typed }] of words.entries()) {
    const missed = await app.near(
      typed.map((word) => `${word} ek`),
      typed.map(() => ids[n] ?? ""),
      3,
    );
    lost.push(...missed);
    if (missed.length === 0) found += 1;
  }
  await app.s.seed("update app.dramas set state = 'hidden' where id = any ($1)", [ids]);
  t.diagnostic(`all ${count} spellings of ${found} of 100 titles, not: ${lost.join(", ")}`);
  assert.ok(found >= 90);
});

test("VD-414.05 100 mixed searches work, also with small words the title has or lacks, and meri wife ka badla", async (t) => {
  const mixed = [
    ["Meri Wife Ka Badla", "meri वाइफ badla"],
    ["बॉस की दुल्हन", "boss ke dulhan"],
    ["The Dark Secret", "dark secret"],
    ["दिल और धड़कन", "dil dhadkan"],
    ["College Ka Pehla Pyaar", "कॉलेज का pehla pyar"],
    ["Hamari Shaadi Ek Dhokha", "hamari शादी dhokha"],
    ["रात का राजा", "the raat ka raja"],
    ["Billionaire Ki Nakli Biwi", "बिलियनेयर नकली बीवी"],
  ];
  const first = "meri wife ka badla";
  const typed = times(99, (n) => `${mixed[n % 8]?.[1] ?? ""} ${inRoman(titleOf(9000 + n, 4000))}`);
  const ids = await release(
    app.s,
    [
      "मेरी वाइफ का बदला",
      ...times(99, (n) => `${mixed[n % 8]?.[0] ?? ""} ${inHindi(titleOf(9000 + n, 4000))}`),
    ].map((title) => ({ title })),
  );
  assert.equal((await app.ids(first))[0], ids[0], first);
  const missed = await app.near([first, ...typed], ids, 3);
  t.diagnostic(`missed ${missed.length} of ${ids.length}: ${missed.slice(0, 5).join(", ")}`);
  assert.equal(new Set([first, ...typed]).size, 100);
  assert.ok(missed.length <= 10);
});

test("VD-414.07 of two titles that sound alike the typed spelling comes first and the other right after it", async () => {
  const pairs = times(50, (n) => {
    const { roman } = { roman: inRoman(titleOf(20_000 + n, 4000)) };
    return [`Shaadi ${roman}`, `Shadi ${roman}`];
  });
  const ids = await release(
    app.s,
    pairs.flat().map((title) => ({ title })),
  );
  for (const [n, [long = "", short = ""]] of pairs.entries()) {
    const [a, b] = ids.slice(n * 2, n * 2 + 2);
    assert.deepEqual((await app.ids(long.toLowerCase())).slice(0, 2), [a, b], long);
    assert.deepEqual((await app.ids(short.toUpperCase())).slice(0, 2), [b, a], short);
  }
});

test("VD-414.10, VD-414.14 titles in ten scripts are found by their own text, and in eight by Roman typing", async (t) => {
  const scripts = {
    ...SCRIPTS,
    hi: WORDS.slice(0, 10),
    ur: [
      "محبت",
      "انتقام",
      "میری شادی",
      "دل کی دھڑکن",
      "رات",
      "بیوی",
      "گھر",
      "خواب",
      "وفا",
      "جدائی",
    ].map((x) => [x, ""]),
  };
  /** @type {Record<string, number>} */
  const share = {};
  for (const [language, pairs] of Object.entries(scripts)) {
    const all = pairs.map(([own = "", roman = ""]) => /** @type {const} */ ([own, roman]));
    const ids = await plantPairs(all);
    for (const [n, [own]] of all.entries()) assert.equal((await app.ids(own))[0], ids[n], own);
    const typed = all.filter(([, roman]) => roman !== "").map(([, roman]) => roman);
    const missed = await app.near(typed, ids, 3);
    share[language] = typed.length - missed.length;
    await app.s.seed("update app.dramas set state = 'hidden' where id = any ($1)", [ids]);
  }
  t.diagnostic(JSON.stringify(share));
  const eight = Object.keys(SCRIPTS).map((language) => share[language] ?? 0);
  assert.ok(eight.reduce((sum, n) => sum + n, 0) >= 80);
});

test("VD-413.06 200 searches by two words in any order, the start of a title, the channel and the synopsis find the drama", async (t) => {
  const [home = ""] = await channels(app.s, 1);
  await app.s.seed("update app.channels set name = 'Khushboo Talkies' where id = $1", [home]);
  /** 50 titles that start with two words few others have, so that each search has one right answer. @param {number} from */
  const rare = (from) =>
    times(500, (n) => titleOf(from + n, 90_000))
      .filter(([one = 0, two = 0]) => one > 1000 && two > 1000)
      .slice(0, 50);
  const [shown, plots] = [rare(40_000), rare(30_000).map(inRoman)];
  const ids = await release(
    app.s,
    shown.map((title, n) => ({
      channel: home,
      title: inHindi(title),
      synopsis: `Ek kahani ${plots[n] ?? ""} ki`,
    })),
  );
  /** @type {[string, string][]} */
  const asked = ids.flatMap((id, n) => {
    const [one = "", two = ""] = inRoman(shown[n] ?? []).split(" ");
    const plot = (plots[n] ?? "").split(" ").slice(0, 2).join(" ");
    return [
      [`${two} ${one}`, id],
      [`${one} ${two.slice(0, 3)}`, id],
      [`${one} khushboo`, id],
      [plot, id],
    ];
  });
  const missed = await app.near(
    asked.map(([text]) => text),
    asked.map(([, id]) => id),
    5,
  );
  t.diagnostic(`missed ${missed.length} of ${asked.length}: ${missed.join(", ")}`);
  assert.equal(asked.length, 200);
  assert.ok(missed.length <= 10);
});

test("VD-413.05 watching decides only between dramas of the same step, and equal ones stand by age, always the same", async () => {
  const ids = await release(
    app.s,
    times(12, (n) => ({
      title: n < 10 ? `Zanjeer ${n < 5 ? "Purani" : "Nayi"}` : "Tooti Zanjeer",
    })),
  );
  const [a, b, c, d, e] = ids;
  await app.s.seed("update app.search_dramas set quality = 900 where drama_id = $1", [ids[10]]);
  await app.s.seed("update app.search_dramas set quality = 500 where drama_id = $1", [d]);
  assert.deepEqual((await app.ids("zanjeer purani")).slice(0, 5), [d, a, b, c, e]);
  const whole = await app.ids("zanjeer");
  assert.deepEqual([whole[0], whole.indexOf(String(ids[10])), whole.length], [d, 10, 12]);
});
