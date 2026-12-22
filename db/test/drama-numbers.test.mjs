// VD-102.02: the numbers people argue about live in packages/policy/src/drama.ts. The database holds them as rules and the
// contract tells them to the apps; the three are compared here, and the one that differs is named.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
const MIGRATION = "db/migrations/0017_catalogue.sql";
const CONTRACT = "packages/contracts/openapi.json";
/** @typedef {{ file: string, name: "freeEpisodes" | "maxEpisodes", value: number }} Said */

/** What the live rules say, not what a file says. @returns {Promise<Said[]>} */
async function database() {
  const rules = await owner.query(`select pg_get_constraintdef(oid) as rule from pg_constraint
    where conrelid in ('app.dramas'::regclass, 'app.episodes'::regclass) and contype = 'c'
    union all select prosrc from pg_proc where oid = 'app.guard_episode'::regproc`);
  const text = rules.rows.map(({ rule }) => String(rule)).join("\n");
  /** @param {Said["name"]} name @param {RegExp} pattern */
  const read = (name, pattern) =>
    [...text.matchAll(pattern)].map((hit) => ({ file: MIGRATION, name, value: Number(hit[1]) }));
  return [
    ...read("freeEpisodes", /free_episodes >= (\d+)/gu),
    ...read("freeEpisodes", /(\d+) > \(select count/gu),
    ...read("freeEpisodes", /\bnumber <= (\d+) and published_at/gu),
    ...read("maxEpisodes", /free_episodes <= (\d+)/gu),
    ...read("maxEpisodes", /\(number <= (\d+)\)/gu),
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

test("VD-102.02 the constants, the database and the contract say the same numbers", async () => {
  assert.deepEqual(DRAMA, {
    freeEpisodes: 5,
    maxEpisodes: 500,
    viewMs: 3000,
    offlineDays: 7,
    widths: [270, 360, 540, 720, 1080],
  });
  const [rules, told] = [await database(), contract(openapi)];
  console.log(
    JSON.stringify({ evidence: "places", database: rules.length, contract: told.length }),
  );
  assert.equal(rules.length, 5);
  assert.deepEqual(differing([...constants(DRAMA), ...rules, ...told]), []);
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
  assert.deepEqual(differing([...constants(DRAMA), ...(await database()), ...told]), [MIGRATION]);
});
