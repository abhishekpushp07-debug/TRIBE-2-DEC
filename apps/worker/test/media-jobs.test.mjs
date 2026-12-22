// VD-206: one owner per media job. A claim holds a lease, every write names its attempt, and a late result changes nothing.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, before, beforeEach, test } from "node:test";
import pg from "pg";
import { adminClient, cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { asWorker, one, rows, seed } from "../dist/test/media/kit.js";

/** @type {Awaited<ReturnType<typeof cloneDb>>} */
let db;
/** @type {pg.Client} */
let admin;
/** @type {pg.Pool} */
let pool;

before(async () => {
  assert.ok(existsSync(new URL("../src/media/jobs.ts", import.meta.url)), "the job queue exists");
  await ensureTemplate();
  db = await cloneDb("medjobs");
  admin = await adminClient(db.name);
  pool = new pg.Pool({ connectionString: db.urls.app_worker, max: 6 });
});
after(async () => {
  await pool.end();
  await admin.end();
  await db.drop();
});
beforeEach(() => admin.query("delete from app.media_jobs"));

/** @param {string} id */
async function worker(id) {
  const { Jobs } = await import("../dist/src/media/jobs.js");
  return new Jobs(asWorker(pool, id), id);
}
/** @param {string} id @returns {Promise<{ state: string, step: string, percent: number, attempt: number, leased_by: string | null, wait: number }>} */
const row = (id) =>
  one(
    admin,
    `select state, step, percent, attempt, leased_by,
       extract(epoch from run_after - now())::float8 as wait from app.media_jobs where id = $1`,
    [id],
  );
/** @param {string} id @returns {Promise<{ state: string, reason: string | null, width: number | null }>} */
const asset = (id) =>
  one(admin, "select state, reason, width from app.media_assets where id = $1", [id]);
/** @param {string} id */
const expire = (id) =>
  admin.query("update app.media_jobs set lease_until = now() - interval '1 s' where id = $1", [id]);
/** @param {Awaited<ReturnType<typeof worker>>} w */
async function claimed(w) {
  const job = await w.claim();
  assert.ok(job, "a job was claimed");
  return job;
}

test("VD-206 eight workers at once: one job has one owner", async () => {
  const s = await seed(admin);
  const crowd = await Promise.all(Array.from({ length: 8 }, (_, i) => worker(`w${i}`)));
  const won = (await Promise.all(crowd.map((w) => w.claim()))).filter((job) => job !== null);
  assert.equal(won.length, 1);
  assert.equal(won[0]?.attempt, 1);
  assert.equal(won[0].asset.object_key, s.key);
  assert.equal((await row(s.job)).state, "leased");
  assert.equal((await asset(s.asset)).state, "processing");
});

test("VD-206 a lost lease: the next worker takes over and the late result is refused", async () => {
  const s = await seed(admin);
  const [late, next] = [await worker("late"), await worker("next")];
  const old = await claimed(late);
  assert.equal(await next.claim(), null, "a live lease is safe");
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
  const w = await worker("w");
  const job = await claimed(w);
  await admin.query("update app.media_assets set generation = 2 where id = $1", [s.asset]);
  assert.equal(await w.beat(job, "convert", 10), false);
  assert.equal(await w.finish(job, () => Promise.reject(new Error("ran"))), false);
  await expire(s.job);
  assert.equal(await w.claim(), null, "an outdated job is never claimed again");
  assert.equal((await row(s.job)).state, "dead");
  assert.equal((await asset(s.asset)).state, "processing", "the newer file is untouched");
});

test("VD-206 three attempts with growing waits, then dead with a reason", async () => {
  const s = await seed(admin);
  const w = await worker("w");
  const waits = [];
  for (const attempt of [1, 2, 3]) {
    const job = await claimed(w);
    assert.equal(job.attempt, attempt);
    await w.fail(job, "the store hung up");
    waits.push((await row(s.job)).wait);
    assert.equal(await w.claim(), null, "it waits");
    await admin.query("update app.media_jobs set run_after = now() where id = $1", [s.job]);
  }
  assert.ok(Number(waits[0]) > 20 && Number(waits[1]) > 3 * Number(waits[0]), String(waits));
  assert.equal((await row(s.job)).state, "dead");
  const { state, reason } = await asset(s.asset);
  assert.deepEqual({ state, reason }, { state: "failed", reason: "CONVERSION_FAILED" });
});

test("VD-206 a file that kills its worker three times is not tried a fourth time", async () => {
  const s = await seed(admin);
  const w = await worker("w");
  for (let i = 0; i < 3; i++) {
    await claimed(w);
    await expire(s.job);
  }
  assert.equal(await w.claim(), null);
  assert.equal((await row(s.job)).state, "dead");
  assert.equal((await asset(s.asset)).reason, "CONVERSION_FAILED");
});

test("VD-206 a refused file ends at once with its one reason; a shutdown gives the attempt back", async () => {
  const s = await seed(admin);
  const w = await worker("w");
  await w.release(await claimed(w));
  const { state, attempt } = await row(s.job);
  assert.deepEqual({ state, attempt }, { state: "queued", attempt: 0 });
  await w.refuse(await claimed(w), "NOT_VERTICAL");
  assert.equal((await row(s.job)).state, "done");
  const ended = await asset(s.asset);
  assert.deepEqual([ended.state, ended.reason], ["rejected", "NOT_VERTICAL"]);
});

test("VD-206 waiting files go before expired leases", async () => {
  const [first, second] = [await seed(admin), await seed(admin)];
  const w = await worker("w");
  assert.equal((await claimed(w)).id, first.job);
  await expire(first.job);
  assert.equal((await claimed(w)).id, second.job);
  assert.equal((await claimed(w)).id, first.job);
});

test("VD-206 progress is written at most once a second and a lost lease stops the work", async () => {
  const { keepLease } = await import("../dist/src/media/jobs.js");
  const s = await seed(admin);
  const w = await worker("w");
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
