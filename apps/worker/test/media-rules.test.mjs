// The rules of 0023, held by the database itself: the AI label, the verdict on one exact file, and who may decide.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { adminClient, cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { one, seed } from "../dist/test/media/kit.js";

/** @type {Awaited<ReturnType<typeof cloneDb>>} */
let db;
/** @type {pg.Client} */
let admin;
/** @type {pg.Pool} */
let api;
before(async () => {
  await ensureTemplate();
  db = await cloneDb("medrules");
  admin = await adminClient(db.name);
  api = new pg.Pool({ connectionString: db.urls.app_user, max: 1 });
  const { ok } = await one(
    admin,
    "select to_regprocedure('app.keep_ai_label()') is not null as ok",
  );
  assert.equal(ok, true, "0023 is applied");
});
after(async () => {
  await api.end();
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
