// VD-105 (plan 07): the store of finished answers inside one API process, without a database.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as edge from "../dist/src/drama/edge.js";

test("VD-105.03 a page that is dropped is read again, also when the database is away", async () => {
  const store = new edge.Snapshots(10);
  let down = false;
  const load = () =>
    down
      ? Promise.reject(new Error("stopped"))
      : Promise.resolve(new edge.Page({}, { about: ["d1"] }));
  await store.get("page", load);
  await store.get("other", () => Promise.resolve(new edge.Page({}, { about: ["d2"] })));
  down = true;
  store.drop(["d1"]);
  await assert.rejects(store.get("page", load), { message: "stopped" });
  assert.equal(store.size, 2, "the other page stays, the empty place is the failed one");
  await store.get("other", load);
});

test("VD-105.04 a read that began before a change never brings the old page back", async () => {
  const store = new edge.Snapshots(1000);
  let old = 0;
  for (let i = 0; i < 1000; i += 1) {
    const [id, key] = [`d${i}`, `k${i}`];
    let title = "old";
    const load = async () => {
      const page = new edge.Page({ title }, { about: [id] });
      for (let turn = Math.floor(Math.random() * 4); turn > 0; turn -= 1) await Promise.resolve();
      return page;
    };
    const early = store.get(key, load);
    for (let turn = Math.floor(Math.random() * 4); turn > 0; turn -= 1) await Promise.resolve();
    title = "new";
    store.drop([id]);
    const answers = await Promise.all([early, store.get(key, load), store.get(key, load)]);
    const texts = answers.slice(1).map((copy) => copy.bytes.toString());
    if (texts.some((text) => text.includes("old"))) old += 1;
    if (!(await store.get(key, load)).bytes.toString().includes("new")) old += 1;
  }
  assert.equal(old, 0);
});

test("VD-105 an expired copy is served during its one refill, and an old one is never served as fresh", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const store = new edge.Snapshots(10);
  let version = 0;
  /** @type {((value?: unknown) => void)[]} */
  const gates = [];
  const load = async () => {
    version += 1;
    const mine = version;
    if (mine > 1) await new Promise((open) => gates.push(open));
    return { version: mine };
  };
  const text = async () => (await store.get("k", load)).bytes.toString();
  assert.equal(await text(), '{"version":1}');
  t.mock.timers.setTime(1_000_000 + edge.FRESH_MS * 2);
  assert.deepEqual(await Promise.all([text(), text()]), ['{"version":1}', '{"version":1}']);
  assert.equal(version, 2, "one refill for both");
  gates.shift()?.();
  await new Promise((done) => setImmediate(done));
  assert.equal(await text(), '{"version":2}');
  t.mock.timers.setTime(1_000_000 + 60_000);
  const late = text();
  await new Promise((done) => setImmediate(done));
  gates.shift()?.();
  assert.equal(
    await late,
    '{"version":3}',
    "past the refill window the caller waits for the new copy",
  );
});

test("VD-105 the store is bounded, the least used key goes first, and copies do not expire together", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const store = new edge.Snapshots(3);
  /** @type {string[]} */
  const loaded = [];
  /** @param {string} key */
  const read = (key) =>
    store.get(key, () => {
      loaded.push(key);
      return Promise.resolve({ key });
    });
  for (const key of ["a", "b", "c", "a", "d", "a", "b"]) await read(key);
  assert.deepEqual(loaded, ["a", "b", "c", "d", "b"]);
  assert.equal(store.size, 3);
  const lives = new Set(Array.from({ length: 50 }, () => edge.freshFor()));
  assert.ok(lives.size > 25);
  assert.ok([...lives].every((ms) => ms >= edge.FRESH_MS && ms <= edge.FRESH_MS * 1.5));
});

test("VD-105.04 a takedown heard while a slow read fails: its readers get no old page", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  for (const heard of ["drop", "clear", "nothing"]) {
    const store = new edge.Snapshots(10);
    /** @type {(error: Error) => void} */
    let fail = () => assert.fail("no read is on its way");
    let first = true;
    /** @returns {Promise<object>} */
    const load = () => {
      if (!first) return new Promise((_, reject) => (fail = reject));
      first = false;
      return Promise.resolve(new edge.Page({ title: "taken down" }, { about: ["d1"] }));
    };
    await store.get("k", load);
    t.mock.timers.tick(edge.PROCESS_MS + 1);
    const waiting = store.get("k", load);
    await new Promise((done) => setImmediate(done));
    if (heard === "drop") store.drop(["d1"]);
    if (heard === "clear") store.clear();
    fail(new Error("too slow"));
    if (heard === "nothing") assert.match((await waiting).bytes.toString(), /taken down/u);
    else await assert.rejects(waiting, { message: "too slow" }, heard);
  }
});

test("VD-105.05 the store is bounded by bytes as well, and keeps what is read most", async () => {
  const store = new edge.Snapshots(1000, 10_000);
  let loads = 0;
  /** @param {string} key */
  const read = (key) =>
    store.get(key, () => {
      loads += 1;
      return Promise.resolve({ text: "x".repeat(1000) });
    });
  for (let i = 0; i < 50; i += 1) {
    await read("hot");
    await read(`cold ${i}`);
  }
  assert.ok(store.size <= 9, `${store.size} answers of 1 KB in 10 KB`);
  assert.equal(loads, 51, "the hot one was read once");
});

test("a copy from the future is read again: a clock set back keeps no old answer", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 10_000_000 });
  const store = new edge.Snapshots(10);
  /** @type {object | null} */
  let page = null;
  const state = async () => (await store.get("k", () => Promise.resolve(page))).state;
  assert.equal(await state(), "unknown");
  t.mock.timers.setTime(10_000_000 - 600_000);
  page = { title: "released" };
  assert.equal(await state(), "shown");
});
