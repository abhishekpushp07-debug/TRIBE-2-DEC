// VD-414 (plan 07): the search key: one Roman spelling for a title and for what people type, in every script and in either
// kind of database. The word sets lie in tests/drama.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { Stage, only } from "./drama.ts";
import { utf8Db } from "./locale-db.ts";
import { release } from "./search-world.ts";

/** @param {string} name */
const read = (name) =>
  JSON.parse(readFileSync(new URL(`../../tests/drama/${name}.json`, import.meta.url), "utf8"));
/** @type {[string, string][]} */
const WORDS = read("words-100");
/** @type {Record<string, [string, string][]>} */
const SCRIPTS = read("words-scripts");

/** @type {Stage} */
let s;
before(async () => {
  s = await Stage.open("search_key");
  const [found] = await s.seed("select to_regprocedure('app.search_key(text)') is not null as ok");
  assert.equal(found?.ok, true, "the search key exists");
});
after(() => s.close());

/** The keys of many texts, in order. @param {readonly string[]} texts @param {Stage["admin"]} [from] */
async function keys(texts, from = s.admin) {
  const { rows } = await from.query(
    "select app.search_key(x) as key from unnest($1::text[]) with ordinality as t (x, n) order by n",
    [texts],
  );
  return rows.map((row) => String(row.key));
}

test("VD-414.01 a Hindi word and its usual Roman spelling give one key", async (t) => {
  const [hindi, roman] = [await keys(WORDS.map(([x]) => x)), await keys(WORDS.map(([, x]) => x))];
  const missed = WORDS.filter((_, i) => hindi[i] !== roman[i]).map(([, typed]) => typed);
  const met = WORDS.length - missed.length;
  t.diagnostic(`${met} of ${WORDS.length} pairs share a key, not: ${missed.join(", ")}`);
  assert.ok(WORDS.length - missed.length >= 80);
  assert.equal(hindi[0], roman[0]);
  assert.ok([...hindi, ...roman].every((key) => /^[a-z0-9]+( [a-z0-9]+)*$/u.test(key)));
});

test("VD-414.04 the common Roman spellings of one word give one key", async () => {
  const same = [
    ["pyaar", "pyar", "piyar", "piyaar", "PYAR"],
    ["shaadi", "shadi", "shaadee", "Shadi!"],
    ["wafa", "vafa", "waphaa"],
    ["fool", "phool", "phul"],
    ["zindagee", "jindagi", "zindagi"],
    ["accha", "achha", "acha"],
    ["lakshmi", "laxmi"],
    ["gaya hai", "gayaa  hai"],
    ["kyun", "kyu", "kyon"],
  ];
  for (const group of same) assert.equal(new Set(await keys(group)).size, 1, group.join(" "));
});

test("VD-414.01 the text itself stays byte for byte as it was written, beside its key", async () => {
  const written = ["आवाज़", "आवाज\u093c", "  Awaaz\u200d  ka  BADLA! ", "É\u0301 ज़ ৯", "বদলা"];
  const ids = await release(
    s,
    written.map((title) => ({ title, synopsis: `${title} ${title}` })),
  );
  const rows = await s.seed(
    `select convert_to(d.title, 'UTF8') = convert_to(x.title, 'UTF8') and convert_to(d.synopsis, 'UTF8') = convert_to(x.title || ' ' || x.title, 'UTF8') as ok,
       r.sound as word
     from unnest($1::uuid[], $2::text[]) with ordinality as x (id, title, n) join app.dramas d on d.id = x.id
       join app.search_dramas r on r.drama_id = x.id order by x.n`,
    [ids, written],
  );
  assert.deepEqual(
    rows.map((row) => row.ok),
    written.map(() => true),
  );
  for (const [n, row] of rows.entries())
    assert.ok(row.word !== "" && row.word !== written[n], String(row.word));
});

/** Five code forms of one Hindi text that look the same on a screen. @param {string} text */
const forms = (text) => [
  text,
  text.normalize("NFD"),
  text.replaceAll("ज़", "\u095b").replaceAll("फ़", "\u095e").replaceAll("ड़", "\u095c"),
  text.replaceAll("्", "्\u200d").replaceAll("ा", "ा\u200c"),
  `\u200e${text.replaceAll("़", "")}\ufeff`,
];
test("VD-414.06 hidden signs, dots under letters, half letters and Hindi digits change no key", async () => {
  const words = WORDS.map(([hindi], i) => `${hindi} ${i}`);
  const wanted = await keys(words);
  for (const form of [0, 1, 2, 3, 4]) {
    assert.deepEqual(await keys(words.map((word) => forms(word)[form] ?? "")), wanted);
  }
  const digits = (/** @type {string} */ x) =>
    x.replace(/\d/gu, (d) => String.fromCodePoint(0x966 + Number(d)));
  assert.deepEqual(await keys(words.map(digits)), wanted);
  const halves = ["सिन्दूर", "सिंदूर", "सम्बन्ध", "संबंध", "हिन्दी", "हिंदी", "हँसी", "हंसी", "पञ्च", "पंच"];
  const made = await keys(halves);
  for (let i = 0; i < halves.length; i += 2) assert.equal(made[i], made[i + 1], halves[i]);
});

test("VD-414.10, VD-414.14 titles in every script keep a key of their own, and Roman typing meets eight of them", async (t) => {
  const urdu = ["محبت", "انتقام", "میری شادی"];
  assert.equal(new Set(await keys(urdu)).size, urdu.length);
  let met = 0;
  for (const [language, pairs] of Object.entries(SCRIPTS)) {
    const [own, roman] = [await keys(pairs.map(([x]) => x)), await keys(pairs.map(([, x]) => x))];
    assert.ok(
      own.every((key) => /^[a-z ]+$/u.test(key)),
      `${language}: ${own.join(", ")}`,
    );
    assert.equal(new Set(own).size, pairs.length, language);
    const missed = pairs.filter((_, i) => own[i] !== roman[i]).map(([, typed]) => typed);
    met += pairs.length - missed.length;
    t.diagnostic(
      `${language}: ${pairs.length - missed.length} of ${pairs.length}, not: ${missed.join(", ")}`,
    );
  }
  t.diagnostic(`${met} of 100 share the exact key`);
  assert.ok(met >= 70);
});

test("VD-414.02 a database made with locale C and one with C.UTF-8 give the same keys", async () => {
  const other = await Stage.open("searchlocale", utf8Db);
  try {
    const texts = [...WORDS, ...Object.values(SCRIPTS).flat()]
      .flat()
      .concat("ÉTÉ à Paris", "МОСКВА");
    const kinds = await Promise.all(
      [s, other].map(({ admin }) =>
        admin.query(
          "select datlocprovider as p from pg_database where datname = current_database()",
        ),
      ),
    );
    assert.notEqual(only(kinds[0]?.rows ?? []).p, only(kinds[1]?.rows ?? []).p);
    assert.deepEqual(await keys(texts, other.admin), await keys(texts));
  } finally {
    await other.close();
  }
});

test("VD-414.12 a rule is data: every step of the rule in use is there, and the key of nothing is nothing", async () => {
  const [row] = await s.as(
    null,
    "select count(*)::int as n from app.key_steps where rule = app.search_rule()",
  );
  assert.ok((row?.n ?? 0) > 20);
  assert.deepEqual(await keys(["", "  ", "!!!", "😡😡", "'\\\"%_&|:*"]), ["", "", "", "", ""]);
});
