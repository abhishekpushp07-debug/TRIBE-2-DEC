// VD-223.13: a changed word list goes in only when it does no worse on the 600 marked phrases than the one in use.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { Stage } from "./drama.ts";

/** @type {Stage} */
let s;
/** @type {string} */
let folder;
before(async () => {
  s = await Stage.open("wordlist");
  folder = await mkdtemp(join(tmpdir(), "words-"));
});
after(async () => {
  await s.close();
  await rm(folder, { recursive: true });
});
const SCRIPT = join(import.meta.dirname, "../../scripts/drama/word-list.ts");
/** @param {string[]} args @returns {Promise<{ code: number, out: string }>} */
function run(...args) {
  const env = { ...process.env, DATABASE_URL: s.worker.options.connectionString };
  return new Promise((done) => {
    execFile(process.execPath, [SCRIPT, ...args], { env, maxBuffer: 4e6 }, (error, out) => {
      done({ code: error === null ? 0 : 1, out });
    });
  });
}
/** @param {string} sheet */
async function load(sheet) {
  const file = join(folder, "sheet.tsv");
  await writeFile(file, sheet);
  const { code, out } = await run("load", file);
  return { code, ...JSON.parse(out) };
}
const lists = async () => (await run("show")).out;

test("VD-223.13 two worse lists are refused with the phrases named, one for its misses and one for what it holds; a better one goes in", async () => {
  const now = await lists();
  const lines = now.trimEnd().split("\n");
  const gaps = lines.filter((line) => !/chut|चूत/u.test(line)).join("\n");
  const less = await load(`${gaps}\n`);
  assert.deepEqual([less.code, less.loaded, less.held], [1, false, []]);
  assert.ok(less.missed.length > 3, less.missed.join());
  const more = await load(`${now}hi\tword\tabuse\tkahani\n`);
  assert.deepEqual([more.code, more.loaded, more.missed], [1, false, []]);
  assert.deepEqual(more.held, ["Teri meri kahaani", "kahani_ghar"]);
  assert.equal(await lists(), now, "a refused list changes nothing");
  const better = await load(`${now}hi\tword\tspam\tlottery lagi\n`);
  assert.deepEqual([better.code, better.loaded, better.missed, better.held], [0, true, [], []]);
  assert.match(await lists(), /^hi\tword\tspam\tlotery lagi$/mu);
  assert.equal((await s.seed("select from app.word_state where edition > read")).length, 1);
});
