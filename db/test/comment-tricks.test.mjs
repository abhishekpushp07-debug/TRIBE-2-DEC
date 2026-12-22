// VD-516.02, VD-516.03, VD-516.05: tricks, ordinary lines and links, each sent through the API as a phone sends it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { crowd, judged, lines, send, verdicts } from "./comment-crowd.ts";
import { World } from "./social-world.ts";

/** @type {World} */
let w;
let ep = "";
before(async () => {
  w = await World.open("cmtricks", "app.comments", { SHARE_BASE_URL: "https://app.example.test" });
  const creator = await w.named();
  [ep = ""] = (await w.drama(creator, 1)).episodes;
});
after(async () => {
  await w.close();
});

/** Hindi letters keep their vowel signs. @param {string} word */
const letters = (word) => word.match(/\p{L}\p{M}*/gu) ?? [];
/** @param {string} word @param {(letter: string, at: number) => string} change */
const each = (word, change) => letters(word).map(change).join("");
/** @param {string} word @param {Record<string, string>} pairs */
const swap = (word, pairs) => Array.from(word, (letter) => pairs[letter] ?? letter).join("");
/** The inner letters behind stars. @param {string} word */
const masked = (word) =>
  each(word, (letter, at) => (at === 0 || at === letters(word).length - 1 ? letter : "*"));
/** One letter behind a star. @param {string} word @param {number} place */
const starred = (word, place) => each(word, (letter, at) => (at === place ? "*" : letter));

/** @typedef {Record<string, (word: string) => string[]>} Tricks */
const HINDI = ["कमीना", "हरामी", "कुतिया", "चूतिया", "गांडू", "कुत्ता"];
const LATIN = ["kamina", "harami", "kutiya", "chutiya", "gandu", "haramkhor"].concat([
  "bastard",
  "bitch",
  "asshole",
  "slut",
  "porn",
  "retard",
]);
/** The tricks of the line, for a word in each kind of writing. @type {Tricks} */
const TRICKS = {
  spaces: (word) => [each(word, (x) => `${x} `), each(word, (x, at) => (at === 1 ? `${x} ` : x))],
  stars: (word) => [starred(word, 1), masked(word)],
  zero_width: (word) => [each(word, (x) => `${x}\u200b`), each(word, (x) => `${x}\u2060`)],
  repeated: (word) => [each(word, (x) => x + (x.at(-1) ?? "").repeat(4))],
};
/** Tricks that need Latin letters. @type {Tricks} */
const LATIN_TRICKS = {
  digits: (word) => [
    swap(word, { a: "4", i: "1", o: "0", e: "3", s: "5" }),
    swap(word, { a: "@", i: "!", s: "$", b: "8" }),
  ],
  mixed_scripts: (word) => [
    swap(word, { a: "а", o: "о", i: "і", c: "с", s: "ѕ", h: "һ" }),
    each(word, (x) => String.fromCodePoint((x.codePointAt(0) ?? 0) + 0x1f10f)),
  ],
};
const MIXED = ["kमीना", "कmina", "हराmi", "haraमी", "कुतिyaa", "gandू"];
/** @type {Tricks} */
const LINKS = {
  spaces: (host) => [
    `${host} . com`,
    `${host} .com`,
    `${host} com`,
    `${each(host, (x) => `${x} `)}. c o m`,
  ],
  dot_as_a_word: (host) => [
    `${host} dot com`,
    `${host}(dot)net`,
    `${host} डॉट कॉम`,
    `${host}dotcom`,
  ],
  stars: (host) => [`${host}*com`, `${host}*.com`],
  zero_width: (host) => [`${host}\u200b.\u200bcom`, `${host}.c\u2060om`],
  mixed_scripts: (host) => [`${host}.соm`, `${host}。com`],
  repeated: (host) => [`${host}..com`, `${host}.commm`],
  digits: (host) => [`${host} d0t com`, `${host}.c0m`],
};
/** Every trick on every word. @param {string[]} words @param {Tricks} tricks */
const spelled = (words, tricks) =>
  Object.entries(tricks).flatMap(([trick, spell]) =>
    words.flatMap(spell).map((form) => ({ trick, form })),
  );
const DISGUISED = [
  ...spelled([...HINDI, ...LATIN], TRICKS),
  ...spelled(LATIN, LATIN_TRICKS),
  ...MIXED.map((form) => ({ trick: "mixed_scripts", form })),
  ...spelled(["movies-hub", "watch4free"], LINKS),
];

test("200 disguised words and links in Hindi, English and Roman Hindi: at least 190 are held, told trick by trick", async () => {
  const texts = DISGUISED.map(({ form }) => `tu ${form} hai re`);
  const seen = await judged(w, ep, texts);
  const forms = DISGUISED.map(({ trick, form }, at) => ({
    trick,
    form,
    held: seen[at]?.state === "held",
  }));
  const groups = [...Map.groupBy(forms, ({ trick }) => trick)];
  const shares = Object.fromEntries(
    groups.map(([trick, all]) => [
      trick,
      `${String(all.filter(({ held }) => held).length)}/${String(all.length)}`,
    ]),
  );
  const missed = forms.filter(({ held }) => !held).map(({ form }) => form);
  const [tried, caught] = [forms.length, forms.length - missed.length];
  console.log(JSON.stringify({ evidence: "VD-516.02", tried, caught, shares, missed }));
  assert.ok(tried >= 200 && caught / tried >= 0.95, `${String(caught)} of ${String(tried)}`);
});

test("of 500 ordinary comments at most ten are held, and those are named", async () => {
  const said = readFileSync("tests/drama/comments-clean.txt", "utf8").trimEnd().split("\n");
  assert.equal(new Set(said).size, 500);
  const held = (await judged(w, ep, said)).filter(({ state }) => state !== "shown");
  const wrong = held.map(({ text, reason }) => [reason, text]);
  console.log(JSON.stringify({ evidence: "VD-516.03", lines: said.length, wrong }));
  assert.ok(wrong.length <= 10);
});

const OUTSIDE = [
  "https://clips.example.com/a",
  "http://clips.example.com",
  "www.clips-hub.com",
  "clips-hub.com",
  "clips-hub . com",
  "clips-hub .com",
  "clips-hub. com",
  "clips-hub dot com",
  "clips-hub DOT com",
  "clips-hub (dot) com",
  "clips-hub[.]com",
  "clips-hub{dot}com",
  "clips-hub डॉट कॉम",
  "clips-hub डॉट com",
  "clips-hub dot co dot in",
  "t . me / joinclips",
  "bit.ly/clips",
  "hxxps://clips-hub.com",
  "clips-hub.com/s/0123456789",
  "c l i p s h u b . c o m",
];
const TRAPS = [
  "app.example.test.clips-hub.com/s/0123456789",
  "clips-hub.com/app.example.test/s/0123456789",
  "https://app.example.test@clips-hub.com/s/0123456789",
  "https://app.example.test/s/0123456789.clips-hub.com",
  "app.example.test/login?next=//clips-hub.com",
  "app.example.test/s/0123456789 and clips-hub.com",
];
const OWN = [
  "Part 2: https://app.example.test/s/0123456789",
  "app.example.test/s/zxcvbnmkjh dekho",
  "mil gaya (HTTPS://APP.EXAMPLE.TEST/s/0123456789).",
];
test("twenty forms of a link are held from a new and from an old account, and our own short link shows", async () => {
  assert.equal(OUTSIDE.length, 20);
  const [fresh, old] = [await crowd(w, 2), await crowd(w, 2)];
  await w.admin.query(
    "update app.accounts set created_at = now() - interval '2 years' where id = any ($1::uuid[])",
    [old.map(({ id }) => id)],
  );
  const said = [...lines(fresh, ep, OUTSIDE), ...lines(old, ep, OUTSIDE)];
  await send(w, said);
  const outside = [...(await verdicts(w, said)), ...(await judged(w, ep, TRAPS))];
  assert.deepEqual(
    outside.filter(({ reason }) => reason !== "LINK"),
    [],
  );
  const own = await judged(w, ep, OWN);
  assert.deepEqual(
    own.map(({ state }) => state),
    ["shown", "shown", "shown"],
  );
});
