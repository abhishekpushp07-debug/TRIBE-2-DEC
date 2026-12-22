// VD-206: one owner per media job. A claim holds a lease, every write names its attempt, and a late result changes nothing.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import pg from "pg";
import { Jobs, keepLease } from "../dist/src/media/jobs.js";
import { adminClient, cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { asWorker, doors, one, rows, seed } from "../dist/test/media/kit.js";

await ensureTemplate();
const db = await cloneDb("medjobs");
const { admin, pool } = await doors(db, adminClient);
const VIDEO = "long";
beforeEach(() => admin.query("delete from app.media_jobs"));

/** @param {string} id */
const worker = (id) => new Jobs(asWorker(pool, id), id);
/** @param {string} id @returns {Promise<{ state: string, step: string, percent: number, attempt: number, leased_by: string | null, last_error: string | null, wait: number }>} */
const row = (id) =>
  one(
    admin,
    `select state, step, percent, attempt, leased_by, last_error,
       extract(epoch from run_after - now())::float8 as wait from app.media_jobs where id = $1`,
    [id],
  );
/** @param {string} id @returns {Promise<{ state: string, reason: string | null, width: number | null }>} */
const asset = (id) =>
  one(admin, "select state, reason, width from app.media_assets where id = $1", [id]);
/** @param {string} id */
const expire = (id) =>
  admin.query("update app.media_jobs set lease_until = now() - interval '1 s' where id = $1", [id]);
/** @param {Jobs} w */
async function claimed(w) {
  const job = await w.claim(VIDEO);
  assert.ok(job, "a job was claimed");
  return job;
}

test("VD-206 eight workers at once: one job has one owner", async () => {
  const s = await seed(admin);
  const crowd = Array.from({ length: 8 }, (_, i) => worker(`w${i}`));
  const won = (await Promise.all(crowd.map((w) => w.claim(VIDEO)))).filter((job) => job !== null);
  assert.equal(won.length, 1);
  assert.equal(won[0]?.attempt, 1);
  assert.equal(won[0].asset.object_key, s.key);
  assert.equal((await row(s.job)).state, "leased");
  assert.equal((await asset(s.asset)).state, "processing");
});

test("VD-206 a lost lease: the next worker takes over and the late result is refused", async () => {
  const s = await seed(admin);
  const [late, next] = [worker("late"), worker("next")];
  const old = await claimed(late);
  assert.equal(await next.claim(VIDEO), null, "a live lease is safe");
  await expire(s.job);
  assert.equal(await late.beat(old, "convert", 40), false, "an expired lease cannot renew itself");
  const now = await claimed(next);
  assert.equal(now.attempt, 2);
  const late1 = await late.finish(old, (c) =>
    c.query("update app.media_assets set width = 1 where id = $1", [s.asset]),
  );
  assert.equal(late1, false);
  assert.equal(await late.beat(old, "convert", 99), false);
  await late.fail(old, "late");
  await late.refuse(old, "DAMAGED");
  await late.release(old);
  const { state, leased_by, percent } = await row(s.job);
  assert.deepEqual(
    { state, leased_by, percent },
    { state: "leased", leased_by: "next", percent: 0 },
  );
  assert.deepEqual(await asset(s.asset), { state: "processing", reason: null, width: null });
  assert.equal(await next.finish(now, () => Promise.resolve()), true);
  assert.deepEqual([(await row(s.job)).state, (await row(s.job)).step], ["done", "finished"]);
});

test("VD-206 a new generation of the file refuses the result of the old one", async () => {
  const s = await seed(admin);
  const w = worker("w");
  const job = await claimed(w);
  await admin.query("update app.media_assets set generation = 2 where id = $1", [s.asset]);
  assert.equal(await w.beat(job, "convert", 10), false);
  assert.equal(await w.finish(job, () => Promise.reject(new Error("ran"))), false);
  await expire(s.job);
  assert.equal(await w.claim(VIDEO), null, "an outdated job is never claimed again");
  assert.equal((await row(s.job)).state, "dead");
  assert.equal((await asset(s.asset)).state, "processing", "the newer file is untouched");
});

test("VD-206 three attempts with growing waits, then dead with a reason", async () => {
  const s = await seed(admin);
  const w = worker("w");
  const waits = [];
  for (const attempt of [1, 2, 3]) {
    const job = await claimed(w);
    assert.equal(job.attempt, attempt);
    await w.fail(job, "the store hung up");
    waits.push((await row(s.job)).wait);
    assert.equal(await w.claim(VIDEO), null, "it waits");
    await admin.query("update app.media_jobs set run_after = now() where id = $1", [s.job]);
  }
  assert.ok(Number(waits[0]) > 20 && Number(waits[1]) > 3 * Number(waits[0]), String(waits));
  assert.equal((await row(s.job)).state, "dead");
  const { state, reason } = await asset(s.asset);
  assert.deepEqual({ state, reason }, { state: "failed", reason: "CONVERSION_FAILED" });
});

test("VD-206 a file that kills its worker three times is not tried a fourth time", async () => {
  const s = await seed(admin);
  const w = worker("w");
  for (let i = 0; i < 3; i++) {
    await claimed(w);
    await expire(s.job);
  }
  assert.equal(await w.claim(VIDEO), null);
  assert.equal((await row(s.job)).state, "dead");
  assert.equal((await asset(s.asset)).reason, "CONVERSION_FAILED");
});

test("VD-206 a refused file ends at once with its one reason; a shutdown gives the attempt back", async () => {
  const s = await seed(admin);
  const w = worker("w");
  await w.release(await claimed(w));
  const { state, attempt } = await row(s.job);
  assert.deepEqual({ state, attempt }, { state: "queued", attempt: 0 });
  await w.refuse(await claimed(w), "NOT_VERTICAL");
  assert.equal((await row(s.job)).state, "done");
  const ended = await asset(s.asset);
  assert.deepEqual([ended.state, ended.reason], ["rejected", "NOT_VERTICAL"]);
});

test("VD-206 a file its owner took back stops the work and stays taken back", async () => {
  const s = await seed(admin);
  const w = worker("w");
  const job = await claimed(w);
  await admin.query("update app.media_assets set state = 'expired' where id = $1", [s.asset]);
  assert.equal(await w.beat(job, "convert", 50), false);
  assert.equal(await w.finish(job, () => Promise.reject(new Error("never runs"))), false);
  await expire(s.job);
  assert.equal(await w.claim(VIDEO), null);
  assert.equal((await row(s.job)).state, "dead");
  assert.equal((await asset(s.asset)).state, "expired");
});

test("VD-209 a job that finds no room waits a minute and loses no attempt", async () => {
  const s = await seed(admin);
  const w = worker("w");
  await w.release(await claimed(w), 60);
  const { attempt, wait } = await row(s.job);
  assert.ok(attempt === 0 && wait > 50, `${attempt} ${wait}`);
});

test("VD-206 progress is written at most once a second and a lost lease stops the work", async () => {
  const s = await seed(admin);
  const w = worker("w");
  const job = await claimed(w);
  let writes = 0;
  const counted = {
    /** @type {typeof w.beat} */
    beat: (...args) => {
      writes++;
      return w.beat(...args);
    },
  };
  const lease = keepLease(counted, job);
  for (let i = 1; i <= 90; i++) {
    lease.report("convert", i);
    await new Promise((ok) => setTimeout(ok, 25));
  }
  assert.ok(writes >= 1 && writes <= 3, `${writes} writes in 2.3 s`);
  assert.ok((await row(s.job)).percent > 20);
  assert.equal(lease.signal.aborted, false);
  await expire(s.job);
  lease.report("pack", 95);
  await new Promise((ok) => setTimeout(ok, 1300));
  assert.equal(lease.signal.aborted, true);
  lease.stop();
});

test("VD-206 only the owner sees the progress of a file", async () => {
  const s = await seed(admin);
  const user = new pg.Client({ connectionString: db.urls.app_user });
  await user.connect();
  /** @param {string} who @param {string} epoch */
  const seen = async (who, epoch) => {
    await user.query("begin");
    await user.query(
      "select set_config('try.actor_id', $1, true), set_config('try.session_epoch', $2, true)",
      [who, epoch],
    );
    const found = await user.query("select step, percent from app.media_jobs");
    await user.query("rollback");
    return found.rowCount;
  };
  const stranger = await seed(admin, { kind: "cover" });
  await admin.query("delete from app.media_jobs where id = $1", [stranger.job]);
  assert.equal(await seen(s.owner, "1"), 1);
  assert.equal(await seen(stranger.owner, "1"), 0, "a second account");
  assert.equal(await seen("", ""), 0, "no session");
  assert.equal(await seen(s.owner, "2"), 0, "a revoked session");
  await user.end();
  assert.equal((await rows(admin, "select from app.media_jobs")).length, 1);
});

test("VD-206 an attempt that ended early offers no preview, and still names the package it began", async () => {
  const s = await seed(admin);
  const w = worker("w");
  const begun = "update app.media_jobs set preview = true, package = repeat('c', 32) where id = $1";
  const see = "select preview, package is not null as named from app.media_jobs where id = $1";
  for (const end of [
    (/** @type {Parameters<Jobs["fail"]>[0]} */ job) => w.release(job),
    (/** @type {Parameters<Jobs["fail"]>[0]} */ job) => w.fail(job, "the store said no"),
  ]) {
    const job = await claimed(w);
    await admin.query(begun, [s.job]);
    assert.equal(await end(job), true);
    assert.deepEqual(await one(admin, see, [s.job]), { preview: false, named: true });
  }
});
