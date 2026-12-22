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

/** The header of a drama's page: its row, with a life at the edge that is drawn between a third and all of the row's 30 s. */
const DRAMA =
  /^public, max-age=10, s-maxage=(?:1[1-9]|2\d|30), stale-while-revalidate=10, stale-if-error=86400$/u;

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
  assert.match(first.headers.get("cache-control") ?? "", DRAMA);
  assert.equal(await first.text(), '{"title":"One"}');
  const same = await get("a", { "if-none-match": `"old", ${etag}` });
  assert.equal(same.status, 304);
  assert.equal(same.headers.get("etag"), etag);
  assert.equal(same.headers.get("cache-control"), first.headers.get("cache-control"));
  assert.equal(await same.text(), "");
  assert.equal((await get("a", { "if-none-match": '"old"' })).status, 200);
});

test("VD-104.05 without a purge no answer is older than 60 s from the change to the phone", () => {
  /** @type {(keyof typeof edge.RULES)[]} */
  const names = ["channel", "drama", "episodes", "share", "feed", "playlists", "search", "missing"];
  assert.deepEqual(Object.keys(edge.RULES), names);
  for (const name of names) {
    const { phone, edge: shared, refill, error } = edge.RULES[name];
    assert.ok(phone + shared + refill + edge.PROCESS_MS / 1000 <= 55, name);
    assert.equal(
      error,
      name === "missing" ? 60 : 86_400,
      "a dead server: the edge goes on for a day",
    );
    assert.equal(
      edge.cacheControl(name, Infinity, 1),
      `public, max-age=${phone}, s-maxage=${shared}, stale-while-revalidate=${refill}, stale-if-error=${error}`,
    );
  }
});

test("an answer ends at the drama's next release, everywhere", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  let version = 0;
  const get = await serve(t, () => {
    version += 1;
    return Promise.resolve(new edge.Page({ version }, { until: new Date(1_010_000) }));
  });
  const first = await get("soon");
  assert.equal(
    first.headers.get("cache-control"),
    "public, max-age=0, s-maxage=10, stale-while-revalidate=0, stale-if-error=86400",
  );
  t.mock.timers.setTime(1_009_500);
  assert.match((await get("soon")).headers.get("cache-control") ?? "", /s-maxage=0,/u);
  t.mock.timers.setTime(1_010_000);
  const before = version;
  await (await get("soon")).text();
  assert.equal(version, before + 1, "nothing made before the release is served after it");
  const far = await serve(t, () =>
    Promise.resolve(new edge.Page({}, { until: new Date(9_000_000) })),
  );
  assert.match((await far("far")).headers.get("cache-control") ?? "", DRAMA);
});

test("rulings 20 and 43: what was public is gone with its reason and nothing else", async (t) => {
  const get = await serve(t, () => Promise.resolve(new edge.Gone("legal", ["d1"])));
  const answer = await get("gone");
  assert.equal(answer.status, 410);
  assert.equal(answer.headers.get("cache-control"), edge.cacheControl("missing", Infinity, 1));
  assert.deepEqual(await answer.json(), {
    type: "https://tribe.invalid/problems/gone",
    title: "This is no longer available",
    status: 410,
    code: "GONE",
    correlationId: "public",
    reason: "legal",
  });
});

test("VD-104.03 the same bytes for every caller, and nothing about the caller", async (t) => {
  const get = await serve(t, () => Promise.resolve({ title: "One" }));
  const callers = [
    {},
    { authorization: "Bearer x", "user-agent": "phone" },
    { cookie: "a=b", "accept-language": "hi" },
    { "accept-language": "en-IN,en;q=0.9", origin: "https://other.example" },
  ];
  const answers = await Promise.all(callers.map((headers) => get("same", headers)));
  assert.equal(new Set(await Promise.all(answers.map((a) => a.text()))).size, 1);
  for (const { headers } of answers)
    for (const name of ["set-cookie", "vary", "x-correlation-id"])
      assert.equal(headers.get(name), null, name);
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
  assert.match(
    cold.headers.get("retry-after") ?? "",
    /^[2-8]$/u,
    "spread, so nobody comes back together",
  );
  t.mock.timers.setTime(1_000_000 + 61 * 60_000);
  assert.equal((await get("warm")).status, 503);
});
