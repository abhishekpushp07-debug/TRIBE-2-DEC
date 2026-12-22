// VD-424.05 (plan 07): a drama that a person stopped by hand while the database was away leaves the answers of this process
// together with its files, and nothing is read from the database for it.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import { Page, Snapshots } from "../dist/src/drama/edge.js";

const FILE = join(import.meta.dirname, "../dist/src/drama/stops.js");
/** @type {typeof import("../dist/src/drama/stops.js")} */
let file;
before(async () => {
  assert.equal(existsSync(FILE), true, "the stops exist");
  file = await import("../dist/src/drama/stops.js");
});
const [A, B] = ["0190a1b2-0000-7000-8000-00000000000a", "0190a1b2-0000-7000-8000-00000000000b"];
const card = (/** @type {string} */ id) => ({ id, title: "Rang", channel: { id: "c" } });

const list = {
  total: 2,
  dramas: [card(A), card(B)],
  shelves: [{ kind: "x", dramas: [card(A)] }],
};
const pages = {
  list: new Page(list, { about: [A, B] }),
  [`drama:${A}`]: new Page({ id: A, title: "Rang" }, { about: [A] }),
  [`episodes:${A}:100`]: new Page({ episodes: [], next: null }, { about: [A] }),
  "share:abc": new Page({ drama_id: A, title: "Rang" }, { about: [A] }),
  [`drama:${B}`]: new Page({ id: B, next_drama_id: A }, { about: [B] }),
};
const away = () => Promise.reject(new Error("the database is away"));

test("VD-424.05 its cards leave every list and its own pages are gone, in old copies and in new ones, until its line ends", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const store = new Snapshots(100);
  const make = (/** @type {string} */ key, /** @type {Page} */ page = pages.list) =>
    store.get(key, () => Promise.resolve(page));
  for (const [key, page] of Object.entries(pages)) await make(key, page);
  const { etag } = await store.get("list", away);
  store.stop(new Set([A]));
  const read = async (/** @type {string} */ key) => {
    const { bytes, ...copy } = await store.get(key, away);
    return { ...copy, body: JSON.parse(bytes.toString()) };
  };
  const left = await read("list");
  assert.deepEqual(left.body, {
    total: 2,
    dramas: [card(B)],
    shelves: [{ kind: "x", dramas: [] }],
  });
  assert.notEqual(left.etag, etag);
  const states = [];
  for (const key of Object.keys(pages)) states.push((await read(key)).state);
  assert.deepEqual(states, ["shown", "unavailable", "unavailable", "unavailable", "shown"]);
  assert.deepEqual((await read(`drama:${B}`)).body, { id: B, next_drama_id: null });
  const later = (await make("new")).bytes;
  assert.equal(later.includes(A), false, "a list made later has no place for it either");
  store.stop(new Set());
  t.mock.timers.setTime(1_100_000);
  assert.equal((await make("list")).bytes.includes(A), true);
});

test("VD-424.05 only the lines of dramas that still run count, and a list that cannot be read changes nothing", async () => {
  const now = 2_000_000;
  const text = JSON.stringify({ [`drama:${A}`]: 2001, [`drama:${B}`]: 1999, "pass:0f": 9999 });
  assert.deepEqual([...file.dramasIn(text, now)], [A]);
  assert.deepEqual([...file.dramasIn(null, now)], [], "no list, no line");
  const answers = [text, new Error("away"), "not a list", null];
  /** @type {(string | string[])[]} */
  const told = [];
  const store = {
    text: () => {
      const answer = answers.shift() ?? null;
      return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
    },
  };
  const tell = (/** @type {ReadonlySet<string>} */ ids) => told.push([...ids]);
  const say = (/** @type {string} */ msg) => told.push(msg);
  const hear = file.listener(store, tell, { now: () => now, say });
  for (let turn = 0; turn < 4; turn += 1) await hear();
  assert.deepEqual(told, [[A], "stops_unheard", "stops_unheard", []]);
});
