// VD-104, VD-105, VD-306 (plan 07): the one way out for a public answer, without a database.
import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import express from "express";

const FILE = join(import.meta.dirname, "../dist/src/drama/edge.js");
/** @type {typeof import("../dist/src/drama/edge.js")} */
let edge;
before(async () => {
  assert.equal(existsSync(FILE), true, "the public read pattern exists");
  edge = await import("../dist/src/drama/edge.js");
});

/**
 * A real listener whose one route answers through publicJson.
 * @param {import("node:test").TestContext} t
 * @param {() => Promise<object | null>} load
 */
async function serve(t, load) {
  const app = express();
  app.get("/drama/:id", (req, res) =>
    edge.publicJson(req, res, `t:${req.params.id}`, "drama", load),
  );
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const address = server.address();
  assert.ok(address !== null && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}/drama/`;
  /** @param {string} id @param {Record<string, string>} [headers] */
  return (id, headers = {}) => fetch(base + id, { headers });
}

test("VD-104 a public answer carries its rule's header and a strong ETag; a match is a 304 with no body", async (t) => {
  const get = await serve(t, () => Promise.resolve({ title: "One" }));
  const first = await get("a");
  const etag = first.headers.get("etag") ?? "";
  assert.equal(first.status, 200);
  assert.match(etag, /^"[\w-]{22,}"$/u);
  assert.equal(first.headers.get("cache-control"), edge.cacheControl("drama"));
  assert.equal(await first.text(), '{"title":"One"}');
  const same = await get("a", { "if-none-match": `"old", ${etag}` });
  assert.equal(same.status, 304);
  assert.equal(same.headers.get("etag"), etag);
  assert.equal(same.headers.get("cache-control"), edge.cacheControl("drama"));
  assert.equal(await same.text(), "");
  assert.equal((await get("a", { "if-none-match": '"old"' })).status, 200);
});

test("VD-306 every rule keeps a copy at most 60 s at the edge and names all four times", () => {
  /** @type {(keyof typeof edge.RULES)[]} */
  const names = ["channel", "drama", "episodes", "share", "feed", "missing"];
  assert.deepEqual(Object.keys(edge.RULES), names);
  for (const name of names) {
    const rule = edge.RULES[name];
    assert.ok(rule.edge <= 60 && rule.phone <= rule.edge, name);
    assert.equal(
      edge.cacheControl(name),
      `public, max-age=${rule.phone}, s-maxage=${rule.edge}, stale-while-revalidate=${rule.refill}, stale-if-error=${rule.error}`,
    );
  }
});

test("VD-104 not found is the same bytes for every reason and is kept for a short time", async (t) => {
  const get = await serve(t, () => Promise.resolve(null));
  const [one, two] = await Promise.all([get("unknown"), get("withdrawn")]);
  assert.deepEqual([one.status, two.status], [404, 404]);
  assert.match(one.headers.get("cache-control") ?? "", /^public, max-age=5, s-maxage=10,/u);
  assert.equal(await one.text(), await two.text());
});

test("VD-105 500 callers on a cold key cause one load and get the same bytes", async (t) => {
  let loads = 0;
  const get = await serve(t, async () => {
    loads += 1;
    await new Promise((done) => setTimeout(done, 300));
    return { loads };
  });
  const answers = await Promise.all(Array.from({ length: 500 }, () => get("cold")));
  const bodies = new Set(await Promise.all(answers.map((r) => r.text())));
  assert.deepEqual([...bodies], ['{"loads":1}']);
  assert.equal(loads, 1);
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

test("VD-105 a failed load serves the last copy for up to an hour; with no copy it is 503 and never cached", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  let down = false;
  let loads = 0;
  const get = await serve(t, () => {
    loads += 1;
    return down ? Promise.reject(new Error("stopped")) : Promise.resolve({ ok: true });
  });
  assert.equal((await get("warm")).status, 200);
  down = true;
  t.mock.timers.setTime(1_000_000 + 30 * 60_000);
  const old = await get("warm");
  assert.equal(old.status, 200);
  assert.equal(await old.text(), '{"ok":true}');
  const before = loads;
  await Promise.all(Array.from({ length: 20 }, () => get("warm")));
  assert.equal(loads, before, "a stopped database is not asked again at once");
  const cold = await get("never");
  assert.equal(cold.status, 503);
  assert.equal(cold.headers.get("cache-control"), "no-store");
  assert.equal(cold.headers.get("retry-after"), "5");
  t.mock.timers.setTime(1_000_000 + 61 * 60_000);
  assert.equal((await get("warm")).status, 503);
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
