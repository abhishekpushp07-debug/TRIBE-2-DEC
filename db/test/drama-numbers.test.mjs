// VD-102.02: the numbers people argue about live in packages/policy/src/drama.ts. The database holds them as rules and the
// contract tells them to the apps; the three are compared here, and the one that differs is named.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { after, test } from "node:test";
import pg from "pg";
import { DRAMA } from "../../packages/policy/dist/index.js";
import { cloneDb, ensureTemplate } from "../testdb.mjs";

await ensureTemplate();
const db = await cloneDb("numbers");
const owner = new pg.Client({ connectionString: db.urls.migrator });
await owner.connect();
after(async () => {
  await owner.end();
  await db.drop();
});

const CONSTANTS = "packages/policy/src/drama.ts";
const CONTRACT = "packages/contracts/openapi.json";
/** @typedef {{ file: string, name: "freeEpisodes" | "maxEpisodes", value: number }} Said */

const chain = join(import.meta.dirname, "../migrations");
const migrations = (await readdir(chain)).filter((name) => !name.endsWith(".down.sql")).sort();
const texts = await Promise.all(migrations.map((name) => readFile(join(chain, name), "utf8")));
/** The last migration that makes a table or a function. @param {string} thing */
const madeIn = (thing) =>
  `db/migrations/${migrations[texts.findLastIndex((text) => text.includes(thing))] ?? "?"}`;

/** What the live rules say, not what a file says: the checks of two tables, and every function that names a number.
 * @returns {Promise<Said[]>} */
async function database() {
  const checks = await owner.query(`select 'table ' || conrelid::regclass || ' (' as thing,
      pg_get_constraintdef(oid) as rule from pg_constraint
    where conrelid in ('app.dramas'::regclass, 'app.episodes'::regclass) and contype = 'c'`);
  const functions =
    await owner.query(`select 'function app.' || proname || '(' as thing, prosrc as rule
    from pg_proc where pronamespace = 'app'::regnamespace`);
  /** @param {Said["name"]} name @param {RegExp} pattern @param {{ thing: string, rule: string }[]} rows */
  const read = (name, pattern, rows) =>
    rows.flatMap(({ thing, rule }) =>
      [...rule.matchAll(pattern)].map((hit) => ({
        file: madeIn(thing),
        name,
        value: Number(hit[1]),
      })),
    );
  return [
    ...read("freeEpisodes", /free_episodes >= (\d+)/gu, checks.rows),
    ...read("maxEpisodes", /\((?:free_episodes|number) <= (\d+)/gu, checks.rows),
    ...read("freeEpisodes", /\bnumber (?:<=|>) (\d+)/gu, functions.rows),
  ];
}

/** Every limit of a member named free_episodes or number in the contract; a number without one has the largest whole number.
 * @param {string} text @returns {Said[]} */
function contract(text) {
  /** @type {Said[]} */
  const said = [];
  JSON.parse(text, (key, value) => {
    const { minimum, maximum = Infinity } = value ?? {};
    if (key === "free_episodes" && minimum !== undefined)
      said.push({ file: CONTRACT, name: "freeEpisodes", value: minimum });
    if (["free_episodes", "number"].includes(key) && maximum < Number.MAX_SAFE_INTEGER)
      said.push({ file: CONTRACT, name: "maxEpisodes", value: maximum });
    return value;
  });
  return said;
}

/** @param {{ freeEpisodes: number, maxEpisodes: number }} numbers @returns {Said[]} */
const constants = ({ freeEpisodes, maxEpisodes }) => [
  { file: CONSTANTS, name: "freeEpisodes", value: freeEpisodes },
  { file: CONSTANTS, name: "maxEpisodes", value: maxEpisodes },
];

/** The files that say another number than most places do. @param {Said[]} said */
function differing(said) {
  const wrong = said.filter(({ name, value }) => {
    const same = said.filter((one) => one.name === name);
    return same.filter((one) => one.value === value).length * 2 <= same.length;
  });
  return [...new Set(wrong.map(({ file }) => file))];
}

const openapi = await readFile(join(import.meta.dirname, "../..", CONTRACT), "utf8");

test("VD-102.02 the constants and the database say the same numbers", async () => {
  assert.deepEqual(DRAMA, {
    freeEpisodes: 5,
    maxEpisodes: 500,
    viewMs: 3000,
    offlineDays: 7,
    widths: [270, 360, 540, 720, 1080],
  });
  const rules = await database();
  console.log(JSON.stringify({ evidence: "places in the database", rules: rules.length }));
  assert.ok(rules.length >= 4, "two limits, the last number and the wall of the first five");
  assert.deepEqual(differing([...constants(DRAMA), ...rules]), []);
});

// The contract has no number before the catalogue joins, and a test that finds none must not look like a proof. So this one is
// there from the day the contract has the address of the dramas; until then VD-102.02 does not count.
if (openapi.includes('"/api/v1/dramas"'))
  test("VD-102.02 the contract tells both numbers, equal to the constants and the database", async () => {
    const told = contract(openapi);
    console.log(JSON.stringify({ evidence: "places in the contract", told: told.length }));
    assert.deepEqual([...new Set(told.map(({ name }) => name))].sort(), [
      "freeEpisodes",
      "maxEpisodes",
    ]);
    assert.deepEqual(differing([...constants(DRAMA), ...(await database()), ...told]), []);
  });

test("VD-102.02 a four in one of them is named with its file", async () => {
  const rules = await database();
  const told = contract('{"free_episodes":{"minimum":5,"maximum":500}}');
  const four = constants({ ...DRAMA, freeEpisodes: 4 });
  assert.deepEqual(differing([...four, ...rules, ...told]), [CONSTANTS]);
  const wrong = contract('{"free_episodes":{"minimum":4,"maximum":500}}');
  assert.deepEqual(differing([...constants(DRAMA), ...rules, ...wrong]), [CONTRACT]);

  const [{ name }] = (
    await owner.query(`select conname as name from pg_constraint
      where conrelid = 'app.dramas'::regclass and pg_get_constraintdef(oid) like '%free_episodes >= 5%'`)
  ).rows;
  await owner.query(
    `alter table app.dramas drop constraint ${String(name)}, add check (free_episodes between 4 and 500)`,
  );
  assert.deepEqual(differing([...constants(DRAMA), ...(await database()), ...told]), [
    madeIn("table app.dramas ("),
  ]);
});
