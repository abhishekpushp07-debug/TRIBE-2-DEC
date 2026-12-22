// VD-307: a takedown is finished when the supplier has emptied its places, not when it said it would; and it ends for a drama of
// 100 episodes too, whose files move side by side and which is purged with one call.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { nothingWaits } from "../../../db/test/back-lab.ts";
import { edgeEnv, FILES, openDouble, putFiles, store } from "../../../db/test/edge-lab.ts";
import { edgeHandlers, file, hour, list, openEdge } from "../../../db/test/purge-lab.ts";
import { openPurge, packages, seed, status, stepped } from "../../../db/test/purge-lab.ts";
import { admin, rowsOf, wait, worker } from "../../../db/test/drama-lab.ts";

/** Works all that is due now. @param {any} outbox */
async function work(outbox) {
  for (let jobs = await outbox.claim(); jobs.length > 0; jobs = await outbox.claim())
    for (const job of jobs) await outbox.process(job);
}
/** @param {any} x */
const hold = (x) => admin.query("update app.dramas set held = true where id = $1", [x.id]);

test("a purge that is taken but not finished opens nothing: the line goes when the supplier says it is done", async () => {
  const env = await edgeEnv("cloudfront");
  const edge = await openDouble(env);
  const x = await seed();
  await putFiles(x);
  await nothingWaits();
  const signed = openEdge(env)(`p/${String(x.id)}/`, hour());
  assert.equal(await status(signed, file(x)), 200);
  const finish = edge.hold();
  await hold(x);
  const handlers = edgeHandlers({ purge: openPurge(env), store, pool: worker });
  const { outbox, clock } = stepped(handlers, { batch: 5, maxAttempts: 5 });
  const lines = async () => {
    const all = await list();
    return x.episodes.filter((/** @type {any} */ e) => `package:${String(e.package)}` in all)
      .length;
  };
  for (let i = 0; i < 4; i++) {
    await work(outbox);
    clock.advance(90_000);
  }
  await wait(5_200); // the edge has read its list again
  assert.deepEqual([await status(signed, file(x)), await lines()], [403, 6]);
  finish();
  await work(outbox);
  await wait(5_200);
  assert.deepEqual([await status(signed, file(x)), await lines()], [404, 0], "nothing is there");
  const open = await rowsOf(
    "select topic from app.outbox_events where state <> 'done' and topic like 'edge.%'",
  );
  assert.deepEqual(open, []);
});

/** A supplier that needs 100 ms for every purge and notes each. @param {import("node:test").TestContext} t @param {string} base */
async function slowSupplier(t, base) {
  /** @type {(string | null)[]} */
  const purged = [];
  const server = createServer((req, res) => {
    purged.push(new URL(String(req.url), base).searchParams.get("url"));
    setTimeout(() => {
      res.end();
    }, 100);
  });
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  await once(server.listen(Number(new URL(base).port), "127.0.0.1"), "listening");
  return purged;
}
/** The package store, 30 ms away. */
const awayStore = Object.fromEntries(
  Object.entries(store).map(([name, call]) => [
    name,
    async (/** @type {[any, any]} */ ...values) => {
      await wait(30);
      return call(...values);
    },
  ]),
);

test("a drama of 100 episodes is taken down in one try, with one purge, at 30 ms a store call and 100 ms a purge", async (t) => {
  const env = await edgeEnv("bunny");
  const base = env.EDGE_BASE_URL;
  const purged = await slowSupplier(t, base);
  const x = await seed({ released: 100 });
  const folder = `p/${String(x.id)}/`;
  await putFiles(x);
  await nothingWaits();
  await hold(x);
  const handlers = edgeHandlers({ purge: openPurge(env), store: awayStore, pool: worker });
  const { outbox, clock } = stepped(handlers, { batch: 5, maxAttempts: 5 });
  const began = performance.now();
  await work(outbox);
  const took = Math.round(performance.now() - began);
  const whole = ["c", "p"].map((root) => `${base}/${root}/${String(x.id)}/*`);
  assert.deepEqual(purged.toSorted(), whole, "one call for its pictures, one for its packages");
  console.log(JSON.stringify({ evidence: "VD-307", episodes: 100, takedown_ms: took }));
  clock.advance(90_000);
  await work(outbox);
  assert.equal(purged.length, 4, "and once more, half a minute later");
  const events = await rowsOf(
    "select state, attempts from app.outbox_events where topic = 'edge.purge' and subject_id = $1",
    [x.id],
  );
  const first = { state: "done", attempts: 1 };
  assert.deepEqual(events, [first, first]);
  const files = (await store.list(folder)).map(({ key }) => key.slice(folder.length));
  const now = await packages(x.id);
  const wanted = now.flatMap((/** @type {string} */ name) => FILES.map((f) => `${name}/${f}`));
  assert.deepEqual(files.sort(), wanted.sort(), "every file is there once, at its new place");
});
