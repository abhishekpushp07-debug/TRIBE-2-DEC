// VD-414 (plan 07): the search key: one Roman spelling for a title and for what people type, in every script and in either
// kind of database. The word sets lie in tests/drama.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import pg from "pg";
import { dropDb, migrate, urls } from "../testdb.mjs";
import { Stage, only } from "./drama.ts";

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

/** The keys of many texts, in order. @param {readonly string[]} texts @param {pg.Client} [from] */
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
  const name = `t_searchlocale_${randomBytes(4).toString("hex")}`;
  const maker = new pg.Client({ connectionString: urls("postgres").provisioner });
  await maker.connect();
  /** @type {pg.Client | undefined} */
  let other;
  try {
    await maker.query(
      `create database ${name} template template0 encoding 'UTF8' locale_provider builtin builtin_locale 'C.UTF-8' locale 'C.UTF-8'`,
    );
    await maker.query(`comment on database ${name} is '${String(process.env.TESTDB_TEMPLATE)}'`);
    await maker.query(`grant create on database ${name} to owner_migrator`);
    const root = new pg.Client({ connectionString: urls(name).provisioner });
    await root.connect();
    await root.query("grant create on schema public to owner_migrator");
    await root.end();
    migrate(name, ["up", "--with-test"]);
    other = new pg.Client({ connectionString: urls(name).migrator });
    await other.connect();
    const texts = [...WORDS, ...Object.values(SCRIPTS).flat()]
      .flat()
      .concat("ÉTÉ à Paris", "МОСКВА");
    const kinds = await Promise.all(
      [s.admin, other].map((c) =>
        c.query("select datlocprovider as p from pg_database where datname = current_database()"),
      ),
    );
    assert.notEqual(only(kinds[0]?.rows ?? []).p, only(kinds[1]?.rows ?? []).p);
    assert.deepEqual(await keys(texts, other), await keys(texts));
  } finally {
    await other?.end();
    await maker.end();
    await dropDb(name);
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
