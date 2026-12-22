// VD-509.08: counts that stand still for five minutes wake somebody, once, and he hears when it is over.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { after, before, test } from "node:test";
import { counting, still, story } from "./numbers-lab.ts";
import { startWorker, until } from "./outbox-kit.ts";
import { World } from "./social-world.ts";
import { urls } from "../testdb.mjs";

/** @type {World} */
let w;
before(async () => {
  w = await World.open("numbersstill", "app.count_deltas");
});
after(async () => {
  await w.close();
});
/** The clock goes on while nobody counts. @param {number} seconds */
async function pass(seconds) {
  const back = (/** @type {string} */ column) =>
    `${column} = ${column} - make_interval(secs => $1)`;
  await w.admin.query(`update app.count_deltas set ${back("made_at")}`, [seconds]);
  await w.admin.query(`update app.count_passes set ${back("passed_at")}`, [seconds]);
}
/** Somebody new likes this drama. @param {string} id */
async function like(id) {
  const answer = await w.call(`PUT /api/v1/me/dramas/${id}/like`, await w.person());
  assert.equal(answer.status, 200);
}

test("VD-509.08 counts stand still for five minutes: one alert with the age of the oldest change, and one when it is over", async () => {
  const { id } = await story(w);
  await counting.foldCounts(w.work);
  /** @type {[string, number][]} */
  const told = [];
  const report = (/** @type {string} */ message, /** @type {Record<string, unknown>} */ fields) => {
    told.push([message, Number(fields.seconds)]);
  };
  const words = () => told.map(([message]) => message);
  const seconds = (/** @type {number} */ n) => told[n]?.[1] ?? 0;
  /** Two processes look at the same moment. */
  const look = () => Promise.all([still(w, report), still(w, report)]);
  await pass(900);
  await look();
  assert.deepEqual(words(), [], "a quiet night: nothing waits to be counted");
  await counting.foldCounts(w.work);
  await like(id);
  await pass(200);
  await like(id);
  await pass(90);
  await look();
  assert.deepEqual(words(), [], "not yet five minutes");
  await pass(20);
  await look();
  assert.deepEqual(words(), ["counts_still"]);
  assert.ok(seconds(0) >= 310 && seconds(0) < 330, `the oldest change is ${seconds(0)} s old`);
  await pass(600);
  await look();
  assert.deepEqual(words(), ["counts_still"], "told once");
  await counting.foldCounts(w.work);
  await look();
  await look();
  assert.deepEqual(words(), ["counts_still", "counts_moving"]);
  assert.ok(seconds(1) >= 910, `it lasted ${seconds(1)} s`);
});

test("VD-509.08 the counting process is stopped: the media process says so once, and once more after the restart", async (t) => {
  const { id } = await story(w);
  const folder = await mkdtemp(`${tmpdir()}/still-`);
  t.after(() => rm(folder, { recursive: true }));
  const start = (/** @type {string} */ role) =>
    startWorker(t, urls(w.name).app_worker, {
      WORKER_ROLE: role,
      WORKER_ID: role,
      MEDIA_WORK_DIR: folder,
      MEDIA_STORE_DIR: folder,
      MEDIA_UNCAGED: "1",
    });
  /** What the media process has told about the counts. @param {import("./outbox-kit.ts").Running} worker */
  const heard = async (worker) => {
    const told = () => [...worker.out().matchAll(/"msg":"(counts_\w+)"/gu)].map((one) => one[1]);
    assert.ok(await until(() => Promise.resolve(told().length > 0)));
    return told();
  };
  const counted = () =>
    until(async () => (await w.count("select count(*) n from app.count_deltas")) === 0);

  await like(id);
  const quick = start("quick");
  assert.ok(await counted());
  assert.equal(await quick.stop(), 0);
  await like(id);
  await pass(320);
  const media = start("media");
  assert.deepEqual(await heard(media), ["counts_still"]);
  start("quick");
  assert.ok(await counted());
  await media.stop();
  assert.deepEqual(
    await heard(start("media")),
    ["counts_moving"],
    "it looks at once when it starts",
  );
});
