// VD-307 with the real worker process and the real store client: a worker that dies at any point of a takedown leaves nothing
// open, a takedown that hangs is told about, and the edge's list is written again every minute whatever happened to it.
import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { FILES } from "../../../db/test/edge-lab.ts";
import { gate, until } from "../../../db/test/outbox-kit.ts";
import { packages, seed } from "../../../db/test/purge-lab.ts";
import { admin, links, rowOf, rowsOf } from "../../../db/test/drama-lab.ts";
import { workerSite } from "../../../db/test/worker-lab.ts";

const site = await workerSite();
/** A drama with its files, and nothing else that waits. */
async function show() {
  const x = await seed();
  await site.putFiles(x);
  await rowsOf("update app.outbox_events set state = 'done' where state = 'queued'");
  return x;
}
/** Held by staff; only the takedown itself is left for the worker. @param {any} x */
const hold = (x) =>
  admin.query(
    `begin; update app.dramas set held = true where id = '${String(x.id)}';
     update app.outbox_events set state = 'done' where topic = 'edge.block' and state = 'queued'; commit`,
  );
/** @param {any} x */
const ended = async (x) =>
  (
    await rowOf(
      "select state from app.outbox_events where topic = 'edge.purge' and subject_id = $1 order by created_at limit 1",
      [x.id],
    )
  ).state === "done";

/** @typedef {import("node:http").IncomingMessage} Req */
/** @param {Req} req */
const writesList = (req) => req.method === "PUT" && String(req.url).includes("blocked.json");
/** @param {Req} req */
const copies = (req) => "x-amz-copy-source" in req.headers;
/** @param {Req} req */
const removes = (req) => req.method === "DELETE";

/** @type {[string, ((die: () => true) => () => void) | null][]} */
const points = [
  ["before the list is written", (die) => site.door.plant((r) => writesList(r) && die(), "")],
  ["after the list was written", (die) => site.door.lose((r) => writesList(r) && die())],
  ["after a file was copied", (die) => site.door.lose((r) => copies(r) && die())],
  ["after a file was removed", (die) => site.door.lose((r) => removes(r) && die())],
  ["while the supplier is asked", (die) => site.answer(() => (die(), null))],
  ["after the supplier's answer, before the commit", null],
];
/** The files lie at the new address and nowhere else, the supplier was asked, and the list names the old one. @param {any} x @param {string} name */
async function isDown(x, name) {
  for (const now of await packages(x.id))
    assert.equal(await site.filesOf(x, String(now)), FILES.length, name);
  const list = await site.list();
  for (const { package: old } of x.episodes) {
    assert.equal(await site.filesOf(x, String(old)), 0, name);
    assert.ok(`package:${String(old)}` in list, name);
  }
  assert.equal(site.purged.at(-1), `/p/${String(x.id)}/*`, name);
}

test("a worker killed at any of six points of a takedown: the next one ends it, and every file is there once", async (t) => {
  /** @type {Record<string, number>} */
  const took = {};
  for (const [name, plan] of points) {
    const x = await show();
    const before = site.door.calls.length;
    const first = site.start(t, {
      OUTBOX_LEASE_MS: "3000",
      WORKER_CRASH_AFTER_REMOTE: plan ? "0" : "1",
    });
    const wrote = () => site.door.calls.slice(before).some((c) => c.includes("blocked.json"));
    assert.ok(await until(() => Promise.resolve(wrote())), `${name}: the worker writes the list`);
    const gone = once(first.child, "exit");
    const undo = plan?.(() => {
      first.child.kill("SIGKILL");
      return true;
    });
    await hold(x);
    const began = performance.now();
    await gone;
    undo?.();
    assert.equal(await ended(x), false, `${name}: it died in the middle`);
    const next = site.start(t, { OUTBOX_LEASE_MS: "3000" });
    assert.ok(await until(() => ended(x)), `${name}: ${next.out().slice(-300)}`);
    took[name] = Math.round(performance.now() - began);
    await isDown(x, name);
    await next.stop();
  }
  console.log(JSON.stringify({ evidence: "VD-307", kill_to_done_ms: took }));
  assert.ok(Math.max(...Object.values(took)) < 60_000);
});

test("the database goes silent in the middle of a takedown: it is done within a minute on new connections", async (t) => {
  const x = await show();
  const door = await gate(t, links.app_worker);
  const w = site.start(t, { DATABASE_URL: door.url });
  assert.ok(await until(() => Promise.resolve(w.out().includes('"started"'))));
  let silent = 0;
  const well = site.answer(() => {
    if (silent === 0) {
      silent = performance.now();
      door.freeze(); // the open connections never answer again, new ones do
    }
    return 200;
  });
  t.after(well);
  await hold(x);
  assert.ok(await until(() => ended(x), 60_000), w.out().slice(-600));
  const took = Math.round(performance.now() - silent);
  console.log(JSON.stringify({ evidence: "VD-307", silent_to_done_ms: took }));
  assert.ok(silent > 0);
});

test("a takedown that stays open gives one line a minute; the list is written again and the rollup goes on beside it", async (t) => {
  const [held, waiting, young] = [await show(), await seed(), await seed()];
  for (const x of [held, waiting, young]) await hold(x);
  // One order is in the hands of a worker that stands still, one waits for its next try, and one second sweep is asked about
  // until the supplier has finished. None is tried in this minute, so nothing but the loop writes the list.
  await rowsOf(
    `update app.outbox_events set created_at = now() - interval '60 seconds', run_after = now() + interval '1 hour',
       state = case when subject_id = $1 then 'leased' else 'queued' end, leased_by = case when subject_id = $1 then 'w-still' end,
       lease_until = case when subject_id = $1 then now() + interval '1 hour' end,
       op_key = case when subject_id = $3 then op_key || ':again' else op_key end
     where topic = 'edge.purge' and state = 'queued' and subject_id in ($1, $2, $3)`,
    [held.id, waiting.id, young.id],
  );
  await rowsOf("update app.watch_rolls set done_to = done_to - interval '10 minutes'");
  const w = site.start(t);
  const began = performance.now();
  const late = () =>
    w
      .out()
      .split("\n")
      .filter((line) => line.includes("edge_takedown_late"))
      .map((line) => JSON.parse(line));
  assert.ok(await until(() => Promise.resolve(late().length === 1)), w.out().slice(-600));
  const [line] = late();
  assert.equal(line.open, 2, "the young second sweep is not late");
  assert.ok(line.seconds >= 60 && line.seconds < 90, String(line.seconds));
  const behind = async () =>
    (await rowOf("select extract(epoch from now() - min(done_to))::int as s from app.watch_rolls"))
      .s;
  assert.ok(await until(async () => (await behind()) <= 75), "the rollup has caught up");
  const right = async () => `package:${String(held.episodes[0].package)}` in (await site.list());
  assert.ok(await until(right));
  await site.spoil(); // as a write that came late would do
  assert.deepEqual(await site.list(), {});
  assert.ok(await until(right, 75_000), "the list is right again within a minute");
  assert.ok(await until(() => Promise.resolve(late().length === 2), 10_000));
  const seconds = Math.round((performance.now() - began) / 1000);
  assert.ok(seconds >= 50 && seconds < 80, `two lines in ${seconds} s`);
  assert.equal(await w.stop(), 0, "SIGTERM ends it with nothing left running");
});
