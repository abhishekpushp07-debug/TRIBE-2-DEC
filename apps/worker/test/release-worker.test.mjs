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

/** What the worker releases of a new drama within 5 s. */
async function comesOut() {
  const id = await dueDrama(s, 1);
  await s.ready(id);
  for (let i = 0; i < 100 && (await released(s, id)).length === 0; i += 1)
    await new Promise((done) => setTimeout(done, 50));
  return released(s, id);
}

test("connections that drop while it looks for due releases do not end the worker", async (t) => {
  const { child, exited } = start({ WORKER_ID: "w-drops", WORKER_POLL_MS: "1" });
  t.after(() => child.kill());
  assert.deepEqual(await comesOut(), [1], "it works before the first drop");
  let dropped = 0;
  for (let i = 0; i < 100 && child.exitCode === null; i += 1) {
    const cut = `select pg_terminate_backend(pid) from pg_stat_activity
      where application_name = 'tribe-worker' and datname = current_database()`;
    dropped += (await s.seed(cut)).length;
    await new Promise((done) => setTimeout(done, 20));
  }
  assert.equal(child.exitCode, null, `it ended after ${dropped} drops`);
  assert.ok(dropped >= 20, `${dropped} drops`);
  assert.deepEqual(await comesOut(), [1], "it works on after the last drop");
  child.kill("SIGTERM");
  assert.equal(await exited, 0);
});

test("the running worker does it by itself", async () => {
  const id = await dueDrama(s, 6);
  await s.ready(id);
  const { child, exited } = start({ WORKER_ID: "w-release" });
  const told = async () => {
    const events =
      "select state from app.outbox_events where topic = 'page.changed' and subject_id = $1";
    return (await s.seed(events, [id])).map((event) => event.state);
  };
  const finished = async () => {
    const states = await told();
    return (
      (await released(s, id)).length === 6 && states.length > 0 && states.every((e) => e === "done")
    );
  };
  for (let i = 0; i < 200 && !(await finished()); i += 1)
    await new Promise((done) => setTimeout(done, 50));
  child.kill("SIGTERM");
  assert.equal(await exited, 0);
  assert.equal((await released(s, id)).length, 6);
  assert.equal(await finished(), true, "every change of a page was told and dealt with");
});
