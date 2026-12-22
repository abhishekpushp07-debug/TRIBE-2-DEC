// VD-320.04: the code of a play and what it points to leave after 180 days; with the account only the person leaves.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { lab, owned } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";
import { forgetMarks } from "../dist/src/edge/marks.js";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("playmarks");
});
after(() => db.close());

const SIGNS = "346789ABCDEFGHJKLMNPQRTUVWXY";
/** The nth code there is. @param {number} n */
const code = (n) =>
  Array.from({ length: 6 }, (_, at) => SIGNS[Math.floor(n / 28 ** at) % 28]).join("");
/** @param {number} days */
const later = (days) => new Date(Date.now() + days * 86_400_000);
const rows = async (where = "true", /** @type {unknown[]} */ values = []) =>
  Number((await db.admin(`select count(*) as n from app.play_marks where ${where}`, values))[0]?.n);
/** One play of a person, marked as the API marks it. @param {string} who @param {string} drama @param {number} n */
const mark = (who, drama, n) =>
  db.as(who, "select app.mark_play($1, gen_random_uuid(), $2)", [drama, [code(n)]]);

test("VD-320.04 with the clock 181 days on no code and nothing it points to is left; until then all of it is", async () => {
  const desk = { pool: db.workers, worker: "w-marks" };
  const [who, d] = [await db.person(), await db.drama()];
  await mark(who.id, d.id, 1);
  const many = Array.from({ length: 6_000 }, (_, i) => code(i + 100));
  await db.admin(
    "insert into app.play_marks (code, account_id, session_id, drama_id, day) select c, $2, gen_random_uuid(), $3, (now() at time zone 'Asia/Kolkata')::date from unnest($1::text[]) c",
    [many, who.id, d.id],
  );
  assert.equal(await forgetMarks(desk, later(180)), false);
  assert.equal(await rows(), 6_001, "180 days");
  assert.equal(await forgetMarks(desk, later(181)), true, "a batch, and more are waiting");
  assert.equal(await forgetMarks(desk, later(181)), false);
  assert.equal(await rows(), 0, "181 days");
});

test("VD-320.04 an account that is erased leaves its plays without a person the same day, and their number stays", async () => {
  const [{ owner }, other, d] = [await owned(db), await db.person(), await db.drama()];
  for (const [i, who] of [owner.id, owner.id, other.id].entries())
    await mark(who, d.id, 50_000 + i);
  await db.as(owner.id, "select app.delete_account(gen_random_uuid()::text)");
  const remove = () => Promise.resolve();
  await shift(db, 13).round({ remove });
  assert.equal(await rows("account_id = $1", [owner.id]), 2, "within the 14 days to come back");
  await shift(db, 14.1).round({ remove });
  assert.equal(await rows("account_id = $1", [owner.id]), 0);
  assert.equal(
    await rows("account_id is null and session_id is null and drama_id = $1", [d.id]),
    2,
  );
  assert.equal(await rows("account_id = $1 and session_id is not null", [other.id]), 1);
  assert.equal(await rows("drama_id = $1", [d.id]), 3, "the number of plays stays");

  const staff = await db.staff("reviewer");
  const c = await db.report(d.id, "privacy");
  await db.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
  const find = "select account_id, session_id, drama_id from app.find_play($1, $2)";
  assert.deepEqual(await db.as(staff.id, find, [c.id, code(50_000)]), [
    { account_id: null, session_id: null, drama_id: d.id },
  ]);
});
