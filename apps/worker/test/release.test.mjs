// VD-115 (plan 07): the worker releases what is due, in number order, and leaves the rest waiting.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import pg from "pg";
import { Stage, only } from "../../../db/test/drama.ts";

const DIST = join(import.meta.dirname, "../dist/src");
/** @type {Stage} */
let s;
/** @type {typeof import("../dist/src/release.js")} */
let worker;
before(async () => {
  s = await Stage.open("release");
  assert.equal(existsSync(join(DIST, "release.js")), true, "the release task exists");
  worker = await import("../dist/src/release.js");
});
after(() => s.close());

/** A scheduled drama whose `count` episodes are all due since a minute ago. @param {number} count */
async function drama(count) {
  const who = await s.account();
  await s.as(who, "insert into app.channels (owner_id, name) values ($1, 'T')", [who.id]);
  const { id } = only(
    await s.as(
      who,
      `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made)
       select id, $1, 'T', 'hi', '{family}', 'U', false from app.channels where owner_id = $1 returning id`,
      [who.id],
    ),
  );
  await s.as(
    who,
    "insert into app.episodes (drama_id, owner_id, number) select $1, $2, n from generate_series(1, $3::int) n",
    [id, who.id, count],
  );
  for (const table of ["dramas", "episodes"])
    await s.as(
      who,
      `update app.${table} set state = 'scheduled', release_at = now() - interval '1 minute' where ${table === "dramas" ? "id" : "drama_id"} = $1`,
      [id],
    );
  return id;
}
/** @param {string} id */
const out = async (id) =>
  (
    await s.seed(
      "select number from app.episodes where drama_id = $1 and state = 'published' order by number",
      [id],
    )
  ).map((e) => e.number);
/** Runs until nothing is due. */
async function drain() {
  while ((await worker.releaseDue(s.worker, "test-worker")) > 0);
}

test("due dramas and episodes go out, episode 6 only after the first five, and nothing early", async () => {
  const [id, late] = [await drama(8), await drama(1)];
  await s.ready(id);
  await s.ready(late);
  await s.seed(
    "update app.episodes set release_at = now() + interval '1 hour' where drama_id = $1",
    [late],
  );
  await worker.releaseDue(s.worker, "test-worker");
  assert.deepEqual(await out(id), [1, 2, 3, 4, 5]);
  await drain();
  assert.deepEqual(await out(id), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(await out(late), []);
  assert.equal(
    only(await s.seed("select state from app.dramas where id = $1", [id])).state,
    "published",
  );
});

test("an unready episode waits and holds back the locked ones, not the other dramas", async () => {
  const [stuck, free] = [await drama(130), await drama(1)];
  await s.ready(stuck);
  await s.ready(free);
  await s.seed("update app.episodes set media_id = null where drama_id = $1 and number = 3", [
    stuck,
  ]);
  await drain();
  assert.deepEqual(await out(stuck), [1, 2, 4, 5]);
  assert.deepEqual(await out(free), [1]);
  await s.ready(stuck);
  await drain();
  assert.equal((await out(stuck)).length, 130);
});

test("two workers at once release each episode once", async () => {
  const id = await drama(5);
  await s.ready(id);
  const [a, b] = await Promise.all(["w-1", "w-2"].map((name) => worker.releaseDue(s.worker, name)));
  await drain();
  assert.ok((a ?? 0) + (b ?? 0) <= 6);
  const rows = await s.seed("select revision from app.episodes where drama_id = $1", [id]);
  assert.deepEqual(
    rows.map((r) => r.revision),
    [3, 3, 3, 3, 3],
  );
});

test("what is more than 10 minutes late stays back; what is due after it goes out", async () => {
  const [missed, id] = [await drama(1), await drama(7)];
  await s.ready(missed);
  await s.ready(id);
  const late = "release_at = now() - interval '11 minutes'";
  await s.seed(`update app.dramas set ${late} where id = $1`, [missed]);
  await s.seed(`update app.episodes set ${late} where drama_id = $1 and number = 6`, [id]);
  await drain();
  assert.deepEqual(await out(id), [1, 2, 3, 4, 5, 7]);
  const state = await s.seed("select state from app.dramas where id = $1", [missed]);
  assert.equal(only(state).state, "scheduled");
});

test("VD-106.05 what is held at its time stays planned, and a lift brings back only what was public", async () => {
  const [held, shut, partly] = [await drama(2), await drama(2), await drama(3)];
  const all = [held, shut, partly];
  for (const id of all) await s.ready(id);
  const later =
    "update app.episodes set release_at = now() + interval '1 hour' where drama_id = $1 and number > $2";
  await s.seed(later, [shut, 1]);
  await s.asWorker("update app.dramas set held = true where id = $1", [held]);
  const hold = "update app.episodes set held = true where drama_id = $1 and number = 2";
  await s.asWorker(hold, [partly]);
  await drain();
  assert.deepEqual([await out(held), await out(partly)], [[], [1, 3]]);
  assert.deepEqual(await out(shut), [1], "public before its channel is suspended");
  const channel =
    "update app.channels set state = $2 where id = (select channel_id from app.dramas where id = $1)";
  await s.asWorker(channel, [shut, "suspended"]);
  const due = "update app.episodes set release_at = now() where drama_id = $1 and number = 2";
  await s.seed(due, [shut]);
  await drain();
  await s.seed(
    "update app.episodes set release_at = now() - interval '11 minutes' where drama_id = $1",
    [shut],
  );
  await s.asWorker(channel, [shut, "active"]);
  await drain();
  const seen = await s.as(null, "select number from app.episodes where drama_id = $1", [shut]);
  assert.deepEqual(
    seen.map((e) => e.number),
    [1],
  );
  await s.asWorker("update app.dramas set held = false where id = $1", [held]);
  await drain();
  assert.deepEqual(await out(held), [1, 2], "a hold lifted within 10 minutes: it goes by itself");
});

test("VD-116.01 the clock passes over what the first five hold back and never stops for it", async () => {
  const [bare, waiting, good] = [await drama(6), await drama(6), await drama(1)];
  for (const id of [bare, waiting, good]) await s.ready(id);
  const move =
    "update app.episodes set state = $4 where drama_id = $1 and number between $2 and $3";
  for (const [from, to] of [
    [1, 5],
    [6, 6],
  ])
    await s.seed(move, [bare, from, to, "published"]);
  await s.seed(move, [bare, 1, 5, "hidden"]);
  await s.seed(move, [waiting, 1, 5, "published"]);
  await s.seed(move, [waiting, 3, 3, "hidden"]);
  await drain();
  const states = await s.seed("select state from app.dramas where id = any ($1) order by state", [
    [bare, waiting, good],
  ]);
  assert.deepEqual(
    states.map((d) => d.state),
    ["published", "published", "scheduled"],
  );
  assert.deepEqual(await out(waiting), [1, 2, 4, 5]);
  assert.deepEqual(await out(good), [1]);
});

test("a drama its creator is changing is left for the next round; nobody waits", async () => {
  const id = await drama(2);
  await s.ready(id);
  const creator = await s.api.connect();
  try {
    await creator.query("begin");
    const lock = "select from app.dramas where id = $1 for no key update";
    const owner = only(
      await s.seed("select owner_id as id from app.dramas where id = $1", [id]),
    ).id;
    await creator.query(
      "select set_config('try.actor_id', $1, true), set_config('try.session_epoch', '1', true)",
      [owner],
    );
    assert.equal((await creator.query(lock, [id])).rowCount, 1);
    const start = performance.now();
    await drain();
    assert.ok(performance.now() - start < 1000);
    assert.deepEqual(await out(id), []);
    await creator.query("commit");
  } finally {
    creator.release();
  }
  await drain();
  assert.deepEqual(await out(id), [1, 2]);
});

test("VD-115.04 a hundred episodes, a worker cut off with half of them, two more after it: each goes out once", async () => {
  const id = await drama(100);
  await s.ready(id);
  const cut = new pg.Client(s.worker.options);
  const ended = new Promise((done) => cut.on("error", done)); // the cut itself
  await cut.connect();
  await cut.query("begin");
  await cut.query("select set_config('try.worker_id', 'w-cut', true)");
  const some =
    "update app.episodes set state = 'published' where drama_id = $1 and number between $2 and $3";
  for (const [from, to] of [
    [1, 5],
    [6, 50],
  ])
    await cut.query(some, [id, from, to]);
  const others = [drain(), drain()];
  await Promise.all(others);
  assert.deepEqual(await out(id), [], "a released half is seen by nobody before its commit");
  const kill = `select pg_terminate_backend(pid) from pg_stat_activity
    where datname = current_database() and state = 'idle in transaction' and usename = 'app_worker'`;
  assert.equal((await s.seed(kill)).length, 1);
  await ended;
  await Promise.all([drain(), drain()]);
  const slots = await s.seed("select revision, state from app.episodes where drama_id = $1", [id]);
  assert.equal(slots.length, 100);
  assert.deepEqual(new Set(slots.map((e) => `${e.state} ${e.revision}`)), new Set(["published 3"]));
});

test("the running worker does it by itself", async () => {
  const id = await drama(6);
  await s.ready(id);
  const { connectionString } = s.worker.options;
  const env = { ...process.env, DATABASE_URL: connectionString, WORKER_ID: "w-release" };
  const child = spawn(process.execPath, [join(DIST, "main.js")], { env, stdio: "ignore" });
  const exited = new Promise((done) => child.once("exit", done));
  const told = async () => {
    const events =
      "select state from app.outbox_events where topic = 'page.changed' and subject_id = $1";
    return (await s.seed(events, [id])).map((event) => event.state);
  };
  const finished = async () => {
    const states = await told();
    return (await out(id)).length === 6 && states.length > 0 && states.every((e) => e === "done");
  };
  for (let i = 0; i < 200 && !(await finished()); i += 1)
    await new Promise((done) => setTimeout(done, 50));
  child.kill("SIGTERM");
  assert.equal(await exited, 0);
  assert.equal((await out(id)).length, 6);
  assert.equal(await finished(), true, "every change of a page was told and dealt with");
});
