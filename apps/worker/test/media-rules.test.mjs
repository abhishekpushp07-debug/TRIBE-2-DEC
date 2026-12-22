// The rules of 0023, held by the database itself: the AI label, the verdict on one exact file, and who may decide.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { adminClient, cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { asWorker, one, rows, seed } from "../dist/test/media/kit.js";

/** @type {Awaited<ReturnType<typeof cloneDb>>} */
let db;
/** @type {pg.Client} */
let admin;
/** @type {pg.Pool} */
let api;
/** @type {pg.Pool} */
let pool;
before(async () => {
  await ensureTemplate();
  db = await cloneDb("medrules");
  admin = await adminClient(db.name);
  api = new pg.Pool({ connectionString: db.urls.app_user, max: 1 });
  pool = new pg.Pool({ connectionString: db.urls.app_worker, max: 2 });
  const { ok } = await one(
    admin,
    "select to_regprocedure('app.keep_ai_label()') is not null as ok",
  );
  assert.equal(ok, true, "0023 is applied");
});
after(async () => {
  await api.end();
  await pool.end();
  await admin.end();
  await db.drop();
});

/** One statement as one signed-in account. @param {string} who @param {string} sql @param {unknown[]} args */
async function as(who, sql, args) {
  const c = await api.connect();
  try {
    await c.query("begin");
    await c.query(
      "select set_config('try.actor_id', $1, true), set_config('try.session_epoch', '1', true)",
      [who],
    );
    const done = await c.query(sql, args);
    await c.query("commit");
    return done.rowCount;
  } catch (error) {
    await c.query("rollback");
    throw error;
  } finally {
    c.release();
  }
}
/** @param {string} drama @returns {Promise<{ ai_made: boolean }>} */
const label = (drama) => one(admin, "select ai_made from app.dramas where id = $1", [drama]);

test("a mark found in a file sets the drama's AI label and the creator cannot take it off", async () => {
  const s = await seed(admin);
  const change = "update app.dramas set ai_made = $2 where id = $1";
  await as(s.owner, change, [s.drama, false]);
  assert.equal((await label(s.drama)).ai_made, false, "without a mark the creator decides");
  await admin.query("update app.media_assets set ai_marks = '{\"ai\": true}' where id = $1", [
    s.asset,
  ]);
  assert.equal((await label(s.drama)).ai_made, true);
  assert.equal(await as(s.owner, change, [s.drama, false]), 1);
  assert.equal((await label(s.drama)).ai_made, true);
  await as(s.owner, change, [s.drama, null]);
  assert.equal((await label(s.drama)).ai_made, true);
  await assert.rejects(
    as(s.owner, "update app.media_assets set ai_marks = null where id = $1", [s.asset]),
    /permission denied/,
  );
});

/** @typedef {Awaited<ReturnType<typeof seed>>} Seeded */
const [SHA, OTHER] = ["a".repeat(64), "b".repeat(64)];
/** A finished conversion, waiting for its verdict. @param {Partial<Parameters<typeof seed>[1]>} [file] */
async function converted(file) {
  const s = await seed(admin, file);
  await admin.query(
    `update app.media_assets set state = 'processing', sha256 = $2, package = replace($1::text, '-', ''),
       digest = $2, manifest = '{}' where id = $1`,
    [s.asset, SHA],
  );
  await admin.query("update app.media_jobs set state = 'done' where id = $1", [s.job]);
  return s;
}
/** @param {string} asset @param {string} verdict @param {string} [sha256] */
const machine = (asset, verdict, sha256 = SHA) =>
  admin.query(
    "insert into app.safety_verdicts (asset_id, sha256, verdict, judge, policy, worst) values ($1, $2, $3, 'test', 'p', 0)",
    [asset, sha256, verdict],
  );
/** @param {string} sql @param {unknown[]} args */
const work = (sql, args) =>
  asWorker(
    pool,
    "w",
  )(async (c) => {
    /** @type {{ rows: { answer: string }[] }} */
    const found = await c.query(sql, args);
    return found.rows[0]?.answer;
  });
/** @param {Seeded} s */
const settle = (s) => work("select app.settle_media($1) as answer", [s.asset]);
/** @param {Seeded} s @param {[string, string]} answer @param {string} [sha256] */
const decide = (s, [verdict, staff], sha256 = SHA) =>
  work("select app.decide_media($1, $2, $3, $4) as answer", [s.asset, sha256, verdict, staff]);
/** @param {Seeded} s @returns {Promise<{ state: string, reason: string | null, package: string | null, generation: number, live: boolean }>} */
const now = (s) =>
  one(
    admin,
    `select m.state, m.reason, m.package, m.generation, m.id in (coalesce(e.media_id, d.id), coalesce(d.cover_id, d.id), coalesce(d.trailer_id, d.id)) as live
       from app.media_assets m join app.dramas d on d.id = m.drama_id left join app.episodes e on e.id = m.episode_id where m.id = $1`,
    [s.asset],
  );
const staff = async () => (await seed(admin)).owner;

test("VD-221 no code can make a file ready without a pass on that exact file", async () => {
  const s = await converted();
  const force =
    "update app.media_assets set state = 'ready' where id = $1 returning state as answer";
  await assert.rejects(work(force, [s.asset]), /no pass/);
  await machine(s.asset, "pass", OTHER);
  await assert.rejects(work(force, [s.asset]), /no pass/, "a pass on another file");
  assert.equal(await settle(s), "review");
  assert.deepEqual([(await now(s)).state, (await now(s)).reason], ["review", "SAFETY_REVIEW"]);
  const good = await converted();
  await machine(good.asset, "pass");
  assert.equal(await settle(good), "ready");
  assert.equal((await now(good)).live, true, "the episode points at it");
});

test("VD-224 a person decides on the exact file they saw, once, and never on their own", async () => {
  const s = await converted();
  await machine(s.asset, "review");
  assert.equal(await settle(s), "review");
  const person = await staff();
  assert.equal(await decide(s, ["pass", person], OTHER), "stale");
  assert.equal(await decide(s, ["pass", s.owner]), "self");
  assert.equal((await now(s)).state, "review");
  const both = await Promise.all([
    decide(s, ["pass", person]),
    decide(s, ["block", await staff()]),
  ]);
  assert.equal(both.filter((answer) => answer === "stale").length, 1, String(both));
  const rowsNow = await rows(
    admin,
    "select from app.safety_verdicts where asset_id = $1 and staff_id is not null",
    [s.asset],
  );
  assert.equal(rowsNow.length, 1);
  const audited = await rows(
    admin,
    "select from app.audit_log where action = 'media.decided' and subject = $1",
    [s.asset],
  );
  assert.equal(audited.length, 1);
  await assert.rejects(decide(s, ["maybe", person]), /verdict/);
});

test("VD-224 pass makes it ready at once, block ends it, and a person outranks the machine", async () => {
  const person = await staff();
  const passed = await converted();
  await machine(passed.asset, "review");
  await settle(passed);
  assert.equal(await decide(passed, ["pass", person]), "ready");
  assert.equal((await now(passed)).live, true);
  await machine(passed.asset, "block");
  assert.equal(
    (await one(admin, "select app.media_verdict($1, $2) as v", [passed.asset, SHA])).v,
    "pass",
  );
  const ended = await converted();
  await settle(ended);
  assert.equal(await decide(ended, ["block", person]), "rejected");
  const { state, reason, package: left, live } = await now(ended);
  assert.deepEqual([state, reason, left, live], ["rejected", "SAFETY_REJECTED", null, false]);
  const stray = await one(admin, "select package from app.media_jobs where id = $1", [ended.job]);
  assert.match(String(stray.package), /^[0-9a-f]{32}$/, "the sweep still knows its package");
});

test("VD-224 a pass on a file that was blocked before conversion sends it to conversion", async () => {
  const s = await converted();
  await admin.query(
    "update app.media_assets set package = null, digest = null, manifest = null where id = $1",
    [s.asset],
  );
  await machine(s.asset, "block");
  assert.equal(await settle(s), "review");
  assert.equal((await now(s)).reason, "SAFETY_BLOCKED");
  assert.equal(await decide(s, ["pass", await staff()]), "queued");
  assert.equal((await now(s)).generation, 2);
  const jobs = await rows(
    admin,
    "select state from app.media_jobs where asset_id = $1 order by generation",
    [s.asset],
  );
  assert.deepEqual(jobs, [{ state: "done" }, { state: "queued" }]);
});

test("VD-213 an older file that finishes late never replaces a newer one", async () => {
  const older = await converted();
  const newer = await converted({ beside: older });
  for (const s of [newer, older]) {
    await machine(s.asset, "pass");
    assert.equal(await settle(s), "ready");
  }
  assert.equal((await now(newer)).live, true);
  assert.equal((await now(older)).live, false);
});

test("VD-223 a cover in doubt holds the release of the drama; a passed one frees it", async () => {
  const cover = await converted({ kind: "cover" });
  await machine(cover.asset, "review");
  await settle(cover);
  const release = "update app.dramas set state = 'published', published_at = now() where id = $1";
  await assert.rejects(as(cover.owner, release, [cover.drama]), { code: "TR004" });
  assert.equal(await decide(cover, ["pass", await staff()]), "ready");
  assert.equal((await now(cover)).live, true);
  assert.equal(await as(cover.owner, release, [cover.drama]), 1);
  const bare = await seed(admin);
  assert.equal(await as(bare.owner, release, [bare.drama]), 1, "no cover, nothing to hold");
});

test("VD-224 creators can neither decide nor read a verdict", async () => {
  const s = await converted();
  for (const sql of [
    "select app.decide_media($1, repeat('a', 64), 'pass', $1)",
    "select app.settle_media($1)",
    "select verdict from app.safety_verdicts where asset_id = $1",
  ])
    await assert.rejects(as(s.owner, sql, [s.asset]), /permission denied/);
});
