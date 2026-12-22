// VD-703, VD-704, VD-707: the worker's rounds: held marks agree with their reasons, old cases close, old words go.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { lab, removal } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("sweeps");
});
after(() => db.close());
/** One round, `days` from now; returns its log lines. @param {number} days */
const round = (days) => shift(db, days).round();

test("a removal nobody appealed closes after a year; one with an open appeal waits and rings on day 5", async () => {
  const [plain, appealed] = [await removal(db), await removal(db)];
  const [n] = await db.as(appealed.d.owner, "select id from app.notices");
  await db.as(appealed.d.owner, "select app.appeal($1, 'please')", [n?.id]);
  const states = async () => {
    const sql = "select state from app.cases where id = $1";
    return [
      (await db.admin(sql, [plain.caseId]))[0]?.state,
      (await db.admin(sql, [appealed.caseId]))[0]?.state,
    ];
  };
  const rings = async (/** @type {number} */ days) =>
    (await round(days)).filter((l) => l.includes('"appeal_due"') && l.includes(appealed.caseId));
  assert.equal((await rings(4.9)).length, 0);
  assert.equal((await rings(5)).length, 1);
  assert.equal((await rings(364)).length, 0, "once");
  assert.deepEqual(await states(), ["decided", "appealed"]);
  await round(367);
  assert.deepEqual(await states(), ["closed", "appealed"]);
});

test("the reported words go 180 days after the decision, and stay under a legal hold", async () => {
  const [one, kept, boss] = [await removal(db), await removal(db), await db.staff("admin")];
  await db.as(boss.id, "select app.legal_hold('drama', $1, 'court', current_date + 9)", [
    kept.d.id,
  ]);
  const seen = async () =>
    (
      await db.admin(
        "select (select seen from app.cases where id = $1) as a, (select seen from app.cases where id = $2) as b",
        [one.caseId, kept.caseId],
      )
    )[0];
  await round(179);
  assert.equal(typeof (await seen())?.a, "string");
  await round(181);
  const now = await seen();
  assert.deepEqual([now?.a, typeof now?.b], [null, "string"]);
  const texts = "select text from app.reports where case_id = $1";
  assert.deepEqual(await db.admin(texts, [one.caseId]), [{ text: "" }]);
});

test("a missing mark is set, a mark without a reason only rings, and nothing is made public by the check", async () => {
  const dramas = [];
  for (let i = 0; i < 5; i++) dramas.push((await db.drama()).id);
  const [missing, extra] = [dramas.slice(0, 3), dramas.slice(3)];
  for (const id of missing)
    await db.worker("select app.restrict('drama', $1, 'hold', 'match', 'copyright', null)", [id]);
  await db.admin("update app.dramas set held = false where id = any ($1)", [missing]);
  await db.admin("update app.dramas set held = true where id = any ($1)", [extra]);
  const lines = await round(0);
  const seen = await db.as(null, "select id from app.dramas where id = any ($1)", [dramas]);
  assert.deepEqual(seen, [], "three hidden again, nothing made public");
  const rings = lines.filter((l) => l.includes("held_without_reason"));
  assert.equal(rings.length, 2);
  for (const id of extra) assert.equal(rings.filter((l) => l.includes(id)).length, 1);
});

test("claims whose 21 days are over are given back by the round, each once", async () => {
  const d = await db.drama();
  const staff = await db.staff("reviewer");
  const claim = "select app.file_claim($1, '\\x00', '\\x00', '{}')";
  const row = {
    receipt: "R00000000000000C1",
    key: "claim-key-0001",
    hash: "a".repeat(64),
    kind: "episode",
    ids: d.episodes.slice(0, 5),
    work: "film",
    proof: "proof",
  };
  await db.as(null, claim, [row]);
  for (const c of await db.admin("select id from app.cases where target_id = any ($1)", [
    row.ids,
  ])) {
    await db.as(staff.id, "select app.case_claim($1, 1)", [c.id]);
    await db.as(staff.id, "select app.case_decide($1, 2, 'remove', false)", [c.id]);
  }
  await Promise.all([round(21.1), round(21.1)]);
  const lifts = "select count(*)::int as n from app.restriction_lifts where why = 'RETURNED'";
  assert.deepEqual(await db.admin(lifts), [{ n: 5 }]);
  assert.equal(
    (await db.as(null, "select id from app.episodes where drama_id = $1", [d.id])).length,
    6,
  );
});
