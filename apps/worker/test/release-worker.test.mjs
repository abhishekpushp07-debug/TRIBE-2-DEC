// VD-115.04 (plan 07): the worker as a running process releases what is due, also when its database lines drop.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { Stage } from "../../../db/test/drama.ts";
import { dueDrama, released } from "../../../db/test/drama-due.ts";

const DIST = join(import.meta.dirname, "../dist/src");
/** @type {Stage} */
let s;
before(async () => {
  s = await Stage.open("release_run");
});
after(() => s.close());

/** The real worker process on this database. @param {Record<string, string>} more */
function start(more) {
  const { connectionString } = s.worker.options;
  const env = { ...process.env, DATABASE_URL: connectionString, ...more };
  const child = spawn(process.execPath, [join(DIST, "main.js")], { env, stdio: "ignore" });
  return { child, exited: new Promise((done) => child.once("exit", done)) };
}

/** A due drama with `count` episodes, and whether all are out and every change of its page is told and dealt with. @param {number} count */
async function comesOut(count) {
  const id = await dueDrama(s, count);
  await s.ready(id);
  const told =
    "select state from app.outbox_events where topic = 'page.changed' and subject_id = $1";
  const finished = async () => {
    const events = await s.seed(told, [id]);
    const all = (await released(s, id)).length === count;
    return all && events.length > 0 && events.every((event) => event.state === "done");
  };
  for (let i = 0; i < 200 && !(await finished()); i += 1)
    await new Promise((done) => setTimeout(done, 50));
  return finished();
}

// Only while no outbox job is in hand: a drop during one still ends the process here; the outbox lane mends that.
test("connections that drop while it looks for due releases do not end the worker", async (t) => {
  const { child, exited } = start({ WORKER_ID: "w-drops", WORKER_POLL_MS: "1" });
  t.after(() => child.kill());
  assert.equal(await comesOut(1), true, "it works before the first drop");
  let dropped = 0;
  for (let i = 0; i < 100 && child.exitCode === null; i += 1) {
    const cut = `select pg_terminate_backend(pid) from pg_stat_activity
      where application_name = 'tribe-worker' and datname = current_database()`;
    dropped += (await s.seed(cut)).length;
    await new Promise((done) => setTimeout(done, 20));
  }
  assert.equal(child.exitCode, null, `it ended after ${dropped} drops`);
  assert.ok(dropped >= 20, `${dropped} drops`);
  assert.equal(await comesOut(1), true, "it works on after the last drop");
  child.kill("SIGTERM");
  assert.equal(await exited, 0);
});

test("the running worker does it by itself", async () => {
  const { child, exited } = start({ WORKER_ID: "w-release" });
  assert.equal(await comesOut(6), true);
  child.kill("SIGTERM");
  assert.equal(await exited, 0);
});
